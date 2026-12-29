"""Settings from the environment (.env). Nothing secret has a default; a missing key turns that feature off."""
import os

from dotenv import load_dotenv

load_dotenv()


def env(name: str, default: str = "") -> str:
    return os.getenv(name, default).strip()


def flag(name: str, default: bool = False) -> bool:
    v = os.getenv(name)
    return default if v is None else v.strip().lower() in ("1", "true", "yes", "on")


APP_ENV = env("APP_ENV", "development")
SITE_URL = env("SITE_URL", "http://localhost:3000").rstrip("/")
API_URL = env("API_URL", "http://localhost:8000").rstrip("/")
DATABASE_URL = env("DATABASE_URL", "postgresql+psycopg://fq:fq@localhost:5432/fq")
STORAGE_DIR = env("STORAGE_DIR", "var/uploads")
PRODUCT_NAME = env("PRODUCT_NAME", "FieldQuote")
DEV_SHOW_CODES = flag("DEV_SHOW_CODES")
# Dev only: a "sign in as super admin" button with no email code. Always off when APP_ENV=production.
DEV_ADMIN_LOGIN = flag("DEV_ADMIN_LOGIN") and APP_ENV != "production"
DEV_ADMIN_EMAIL = env("DEV_ADMIN_EMAIL", "admin@fieldquote.local").strip().lower()
SESSION_DAYS = int(env("SESSION_DAYS", "30"))
TRIAL_DAYS = int(env("TRIAL_DAYS", "14"))
PLATFORM_FEE_PCT = float(env("PLATFORM_FEE_PCT", "1.0"))      # our cut of each client payment processed online
PAYMENTS_TEST_MODE = flag("PAYMENTS_TEST_MODE", APP_ENV != "production")   # a fake checkout when no provider is connected
