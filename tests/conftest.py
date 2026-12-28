import os

os.environ.update({"DATABASE_URL": os.getenv("TEST_DATABASE_URL", "postgresql+psycopg://fq:fq@localhost:5432/fq_test"), "DEV_SHOW_CODES": "1",
                   "AI_PROVIDER": "fake", "PAYMENTS_TEST_MODE": "1", "STORAGE_DIR": "/tmp/fq-test-uploads", "APP_ENV": "test",
                   "RESEND_API_KEY": "", "OPENAI_API_KEY": "", "STRIPE_SECRET_KEY": "", "TAP_SECRET_KEY": "", "PLATFORM_FEE_PCT": "1", "SITE_URL": "http://localhost:3000", "API_URL": "http://localhost:8000"})

import pytest  # noqa: E402
from sqlalchemy import text  # noqa: E402


@pytest.fixture(scope="session", autouse=True)
def _schema():
    import subprocess
    subprocess.run(["alembic", "upgrade", "head"], check=True, capture_output=True)
    from app import db
    with db.engine.begin() as c:
        tables = [r[0] for r in c.execute(text("SELECT tablename FROM pg_tables WHERE schemaname = 'public' AND tablename <> 'alembic_version'"))]
        c.execute(text("TRUNCATE " + ", ".join(tables) + " CASCADE"))
    yield


@pytest.fixture(autouse=True)
def _limits():
    from app.routes import auth
    auth._hits.clear()
