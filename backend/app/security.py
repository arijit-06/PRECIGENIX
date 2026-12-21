import hashlib
import hmac
import secrets
import uuid
from datetime import datetime, timedelta, timezone

import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.models import User, UserRole

bearer_scheme = HTTPBearer(auto_error=False)


def hash_password(password: str) -> str:
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            hashed_password.encode("utf-8"),
        )
    except ValueError:
        return False


def generate_patient_hash(user_id: uuid.UUID, full_name: str) -> str:
    """Deterministic pseudonymized tag: pt_<16_hex_chars> using HMAC-SHA256."""
    settings = get_settings()
    normalized_name = " ".join(full_name.strip().lower().split())
    message = f"{user_id}:{normalized_name}".encode("utf-8")
    digest = hmac.new(
        settings.SERVER_HASH_SECRET.encode("utf-8"),
        message,
        hashlib.sha256,
    ).hexdigest()
    return f"pt_{digest[:16]}"


def hash_exchange_code(code: str) -> str:
    settings = get_settings()
    return hmac.new(
        settings.LINK_TOKEN_SECRET.encode("utf-8"),
        code.strip().encode("utf-8"),
        hashlib.sha256,
    ).hexdigest()


def verify_exchange_code(code: str, code_hash: str) -> bool:
    return hmac.compare_digest(hash_exchange_code(code), code_hash)


def generate_exchange_code() -> str:
    """Cryptographically secure 6-digit numeric exchange code."""
    return f"{secrets.randbelow(1_000_000):06d}"


def create_access_token(user: User) -> str:
    settings = get_settings()
    now = datetime.now(timezone.utc)
    payload = {
        "sub": str(user.id),
        "username": user.username,
        "role": user.role.value,
        "patient_hash": user.patient_hash,
        "iat": int(now.timestamp()),
        "exp": int((now + timedelta(minutes=settings.JWT_EXPIRE_MINUTES)).timestamp()),
    }
    return jwt.encode(payload, settings.JWT_SECRET, algorithm=settings.JWT_ALGORITHM)


def create_link_jwt(patient_hash: str, nonce: str, expires_at: datetime) -> str:
    settings = get_settings()
    payload = {
        "patient_hash": patient_hash,
        "nonce": nonce,
        "exp": int(expires_at.timestamp()),
    }
    return jwt.encode(payload, settings.LINK_TOKEN_SECRET, algorithm="HS256")


def decode_link_jwt(token: str) -> dict:
    settings = get_settings()
    try:
        return jwt.decode(token, settings.LINK_TOKEN_SECRET, algorithms=["HS256"])
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="QR link token has expired.",
        ) from exc
    except jwt.PyJWTError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid QR link token signature.",
        ) from exc


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required.",
        )

    settings = get_settings()
    try:
        payload = jwt.decode(
            credentials.credentials,
            settings.JWT_SECRET,
            algorithms=[settings.JWT_ALGORITHM],
        )
        user_id = uuid.UUID(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError) as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token.",
        ) from exc

    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User account not found or inactive.",
        )
    return user


def require_role(allowed_roles: list[UserRole | str]):
    normalized = {
        r.value if isinstance(r, UserRole) else str(r) for r in allowed_roles
    }

    def dependency(current_user: User = Depends(get_current_user)) -> User:
        if current_user.role.value not in normalized:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Insufficient role permissions for this action.",
            )
        return current_user

    return dependency
