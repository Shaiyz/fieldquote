"""AI features: follow-ups, photo measurements, recommended option, time zone.

Revision ID: 0002_ai_features
Revises: 0001_initial
"""
from alembic import op

revision = "0002_ai_features"
down_revision = "0001_initial"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
    ALTER TABLE businesses
        ADD COLUMN timezone text NOT NULL DEFAULT 'America/New_York',
        ADD COLUMN followups_enabled boolean NOT NULL DEFAULT true,
        ADD COLUMN followup_channels text[] NOT NULL DEFAULT '{email,sms}',
        ADD COLUMN quote_followup_days int[] NOT NULL DEFAULT '{2,5,10}',      -- days after the quote was sent
        ADD COLUMN invoice_reminder_days int[] NOT NULL DEFAULT '{0,3,7}';     -- days after the due date
    UPDATE businesses SET timezone = CASE country WHEN 'SA' THEN 'Asia/Riyadh' WHEN 'AE' THEN 'Asia/Dubai'
                                                  WHEN 'CA' THEN 'America/Toronto' ELSE 'America/New_York' END;

    ALTER TABLE quotes
        ADD COLUMN followups_paused boolean NOT NULL DEFAULT false,
        ADD COLUMN measurements jsonb NOT NULL DEFAULT '[]';   -- [{id, label, value, unit, basis, confidence, confirmed, lineIds}]
    ALTER TABLE quote_options ADD COLUMN recommended boolean NOT NULL DEFAULT false;
    ALTER TABLE quote_lines ADD COLUMN measurement_id text;     -- qty follows this measurement when it's confirmed or edited
    ALTER TABLE invoices ADD COLUMN reminders_paused boolean NOT NULL DEFAULT false;

    CREATE TABLE followups (
        id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        business_id uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
        doc_kind    text NOT NULL CHECK (doc_kind IN ('quote','invoice')),
        doc_id      uuid NOT NULL,
        step        int NOT NULL,
        message     text NOT NULL,
        channels    jsonb NOT NULL DEFAULT '{}',
        sent_at     timestamptz NOT NULL DEFAULT now(),
        UNIQUE (doc_kind, doc_id, step)
    );
    CREATE INDEX followups_doc ON followups (doc_kind, doc_id);
    """)


def downgrade():
    op.execute("""
    DROP TABLE followups;
    ALTER TABLE invoices DROP COLUMN reminders_paused;
    ALTER TABLE quote_lines DROP COLUMN measurement_id;
    ALTER TABLE quote_options DROP COLUMN recommended;
    ALTER TABLE quotes DROP COLUMN followups_paused, DROP COLUMN measurements;
    ALTER TABLE businesses DROP COLUMN timezone, DROP COLUMN followups_enabled, DROP COLUMN followup_channels,
        DROP COLUMN quote_followup_days, DROP COLUMN invoice_reminder_days;
    """)
