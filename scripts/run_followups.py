"""Send due follow-ups. Run every hour (cron: 7 * * * * cd /app && uv run python scripts/run_followups.py)."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from app.services import followups  # noqa: E402

print(followups.run())
