from contextlib import asynccontextmanager
import logging

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import Base, SessionLocal, engine, get_db
from app.routers import admin, auth, doctor, links, patient, triage
from app.seed import seed_database

logger = logging.getLogger(__name__)
settings = get_settings()


def _validate_production_config() -> None:
    if settings.ENVIRONMENT.lower() != "production":
        return
    defaults = [
        ("JWT_SECRET", settings.JWT_SECRET),
        ("SERVER_HASH_SECRET", settings.SERVER_HASH_SECRET),
        ("LINK_TOKEN_SECRET", settings.LINK_TOKEN_SECRET),
    ]
    weak = [name for name, val in defaults if not val or val.startswith("dev-")]
    if weak:
        raise RuntimeError(
            f"Refusing to start in production with default secrets: {', '.join(weak)}"
        )
    if settings.AUTO_SEED:
        raise RuntimeError(
            "Refusing to start in production with AUTO_SEED=true (demo credentials)."
        )


@asynccontextmanager
async def lifespan(_app: FastAPI):
    _validate_production_config()
    if settings.AUTO_CREATE_TABLES:
        try:
            Base.metadata.create_all(bind=engine)
        except Exception as exc:  # noqa: BLE001
            logger.warning("Startup table creation skipped: %s", exc)
    if settings.AUTO_SEED:
        try:
            with SessionLocal() as session:
                seed_database(session)
        except Exception as exc:  # noqa: BLE001
            logger.warning("Startup seed skipped: %s", exc)
    yield


app = FastAPI(
    title="Between Visits v2 API",
    version="2.0.0",
    description="FastAPI + PostgreSQL backend for Between Visits (Team PRECIGENIX).",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.allowed_origins_list,
    allow_origin_regex=settings.ALLOW_ORIGIN_REGEX or None,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/", tags=["health"])
def root():
    return {
        "app": "Between Visits v2 API",
        "status": "ok",
        "health": "/api/health",
        "docs": "/docs",
    }


@app.get("/api/health", tags=["health"])
def health_check(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        return {"status": "ok", "db": "connected"}
    except Exception as exc:  # noqa: BLE001
        return JSONResponse(
            status_code=503,
            content={"status": "degraded", "db": "disconnected", "detail": str(exc)},
        )


app.include_router(auth.router)
app.include_router(admin.router)
app.include_router(links.router)
app.include_router(patient.router)
app.include_router(triage.router)
app.include_router(doctor.router)
