import os
from pathlib import Path
from dotenv import load_dotenv

# Load .env from project root or backend directory if present
ROOT_DIR = Path(__file__).resolve().parents[2]
BACKEND_DIR = Path(__file__).resolve().parents[1]

_override_env = not bool(os.getenv("PYTEST_CURRENT_TEST"))
load_dotenv(ROOT_DIR / ".env", override=_override_env)
load_dotenv(BACKEND_DIR / ".env", override=False)


def get_database_url() -> str:
    return os.getenv("DATABASE_URL") or "sqlite:///./app.db"


def get_env_serper_key() -> str | None:
    val = os.getenv("SERPER_API_KEY", "").strip()
    return val or None


def get_env_gemini_key() -> str | None:
    val = os.getenv("GEMINI_API_KEY", "").strip()
    return val or None


def get_admin_credentials() -> tuple[str | None, str | None]:
    email = os.getenv("ADMIN_EMAIL", "").strip() or None
    password = os.getenv("ADMIN_PASSWORD", "").strip() or None
    return email, password


def get_jwt_secret() -> str:
    secret = os.getenv("JWT_SECRET", "").strip()
    return secret or "dev-insecure-fallback-change-in-env"


def resolve_api_keys(settings) -> tuple[str | None, str | None]:
    """Resolve SERPER and GEMINI API keys: SQLite Settings override first, .env fallback."""
    serper_key = (settings.serper_api_key or "").strip() if settings else ""
    gemini_key = (settings.gemini_api_key or "").strip() if settings else ""
    return (
        serper_key or get_env_serper_key(),
        gemini_key or get_env_gemini_key(),
    )
