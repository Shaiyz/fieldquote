"""Make (or promote) a platform admin: uv run python scripts/make_admin.py you@company.com"""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app import db  # noqa: E402

email = sys.argv[1].strip().lower()
db.execute("""INSERT INTO users (email, role) VALUES (:e, 'super_admin') ON CONFLICT (email) DO UPDATE SET role = 'super_admin'""", e=email)
print(f"{email} is a platform admin. Sign in with the email code.")
