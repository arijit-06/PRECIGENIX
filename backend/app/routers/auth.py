import time
import uuid
from collections import defaultdict

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User, UserRole
from app.schemas import LoginRequest, LoginResponse, RegisterRequest, UserPublic
from app.security import (
    create_access_token,
    generate_patient_hash,
    get_current_user,
    hash_password,
    verify_password,
)
from app.services.audit import log_audit_event

router = APIRouter(prefix="/api/auth", tags=["auth"])

# Simple in-memory login rate limiter: max 10 failed attempts per 5 min per (IP, username)
_LOGIN_ATTEMPTS: dict[tuple[str, str], list[float]] = defaultdict(list)
_WINDOW_SECONDS = 300
_MAX_ATTEMPTS = 10


def _check_rate_limit(key: tuple[str, str]) -> None:
    now = time.monotonic()
    # Periodically prune stale keys so memory stays bounded
    if len(_LOGIN_ATTEMPTS) > 200:
        stale_keys = [
            k
            for k, v in _LOGIN_ATTEMPTS.items()
            if not v or all(now - ts >= _WINDOW_SECONDS for ts in v)
        ]
        for k in stale_keys:
            _LOGIN_ATTEMPTS.pop(k, None)

    recent = [ts for ts in _LOGIN_ATTEMPTS[key] if now - ts < _WINDOW_SECONDS]
    if recent:
        _LOGIN_ATTEMPTS[key] = recent
    else:
        _LOGIN_ATTEMPTS.pop(key, None)
    if len(recent) >= _MAX_ATTEMPTS:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail="Too many failed login attempts. Please wait 5 minutes and try again.",
        )


@router.post("/login", response_model=LoginResponse)
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    username = payload.username.strip()
    client_ip = request.client.host if request.client else "unknown"
    rl_key = (client_ip, username.lower())
    _check_rate_limit(rl_key)

    try:
        user = db.scalar(select(User).where(User.username == username))
    except OperationalError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Database unavailable. Please check PostgreSQL connection.",
        ) from exc

    if user is None or not user.is_active or not verify_password(payload.password, user.password_hash):
        _LOGIN_ATTEMPTS[rl_key].append(time.monotonic())
        try:
            log_audit_event(
                db,
                actor_id=user.id if user else None,
                actor_role=user.role.value if user else "anonymous",
                action="auth.login_failed",
                metadata={"username": username},
            )
            db.commit()
        except OperationalError:
            db.rollback()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username or password.",
        )

    _LOGIN_ATTEMPTS.pop(rl_key, None)
    token = create_access_token(user)
    log_audit_event(
        db,
        actor_id=user.id,
        actor_role=user.role.value,
        action="auth.login_success",
        target_patient_hash=user.patient_hash,
        metadata={"username": user.username},
    )
    db.commit()

    return LoginResponse(
        access_token=token,
        user=UserPublic.model_validate(user),
    )


@router.post("/register", response_model=LoginResponse, status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    username = payload.username.strip().lower()
    existing = db.scalar(select(User).where(User.username == username))
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Username is already taken.",
        )

    role = UserRole(payload.role)
    user_id = uuid.uuid4()
    patient_hash = (
        generate_patient_hash(user_id, payload.full_name)
        if role == UserRole.patient
        else None
    )
    user = User(
        id=user_id,
        username=username,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        role=role,
        patient_hash=patient_hash,
        emergency_contact_phone=payload.emergency_contact_phone,
        is_active=True,
    )
    db.add(user)
    log_audit_event(
        db,
        actor_id=user.id,
        actor_role=user.role.value,
        action="auth.registered",
        target_patient_hash=patient_hash,
        metadata={"username": username},
    )
    db.commit()

    token = create_access_token(user)
    return LoginResponse(
        access_token=token,
        user=UserPublic.model_validate(user),
    )


@router.get("/me", response_model=UserPublic)
def get_me(current_user: User = Depends(get_current_user)):
    return UserPublic.model_validate(current_user)
