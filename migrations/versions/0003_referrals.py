"""Referral program: contractors and call-center agents refer new companies and earn a share of their subscription.

- referral_settings: one row with the platform default percent and how many months commission runs.
- call_centers: partner organisations. Their percent (and months) applies to all their agents unless an agent has its own.
- referrers: anyone with a referral code. kind 'user' = a FieldQuote user (one per user), kind 'agent' = a call-center agent.
- businesses.referred_by: the referrer that brought the company in (set at onboarding from the code, or by the super admin).
- referral_commissions: one line per paid Paddle transaction (and a negative line per refund), with the percent used.
- referral_payouts: money the super admin paid out by hand. Agents' commissions are paid to their call center.

Revision ID: 0003_referrals
Revises: 0002_ai_features
"""
from alembic import op

revision = "0003_referrals"
down_revision = "0002_ai_features"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("""
    CREATE TABLE referral_settings (
        id           int PRIMARY KEY DEFAULT 1 CHECK (id = 1),
        enabled      boolean NOT NULL DEFAULT true,
        default_pct  numeric(5,2) NOT NULL DEFAULT 20 CHECK (default_pct BETWEEN 0 AND 100),
        months       int NOT NULL DEFAULT 12 CHECK (months BETWEEN 1 AND 120),
        hold_days    int NOT NULL DEFAULT 30 CHECK (hold_days BETWEEN 0 AND 120),   -- refund window before a commission can be paid out
        updated_at   timestamptz NOT NULL DEFAULT now()
    );
    INSERT INTO referral_settings (id) VALUES (1);

    CREATE TABLE call_centers (
        id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        name           text NOT NULL,
        contact_name   text,
        email          text,
        phone          text,
        country        text,
        commission_pct numeric(5,2) NOT NULL CHECK (commission_pct BETWEEN 0 AND 100),
        months         int CHECK (months BETWEEN 1 AND 120),           -- empty = platform default
        payout_details text,                                           -- bank account etc., shown to the super admin only
        notes          text,
        active         boolean NOT NULL DEFAULT true,
        portal_token   text NOT NULL UNIQUE,                            -- read-only stats link for the center
        created_at     timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE referrers (
        id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        code           text NOT NULL UNIQUE,
        kind           text NOT NULL CHECK (kind IN ('user','agent')),
        user_id        uuid UNIQUE REFERENCES users(id) ON DELETE CASCADE,
        call_center_id uuid REFERENCES call_centers(id) ON DELETE CASCADE,
        name           text,
        email          text,
        phone          text,
        commission_pct numeric(5,2) CHECK (commission_pct BETWEEN 0 AND 100),   -- empty = call center's, then platform default
        months         int CHECK (months BETWEEN 1 AND 120),
        payout_details text,
        active         boolean NOT NULL DEFAULT true,
        created_at     timestamptz NOT NULL DEFAULT now(),
        CHECK ((kind = 'user' AND user_id IS NOT NULL AND call_center_id IS NULL) OR (kind = 'agent' AND call_center_id IS NOT NULL))
    );
    CREATE INDEX referrers_center ON referrers (call_center_id);

    ALTER TABLE businesses ADD COLUMN referred_by uuid REFERENCES referrers(id) ON DELETE SET NULL;
    ALTER TABLE businesses ADD COLUMN referred_at timestamptz;
    CREATE INDEX businesses_referred_by ON businesses (referred_by);

    CREATE TABLE referral_payouts (
        id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        referrer_id    uuid REFERENCES referrers(id) ON DELETE RESTRICT,
        call_center_id uuid REFERENCES call_centers(id) ON DELETE RESTRICT,
        amount         numeric(12,2) NOT NULL,
        currency       text NOT NULL DEFAULT 'USD',
        method         text NOT NULL DEFAULT 'bank_transfer',
        reference      text,
        note           text,
        paid_at        timestamptz NOT NULL DEFAULT now(),
        created_by     uuid REFERENCES users(id) ON DELETE SET NULL,
        CHECK ((referrer_id IS NULL) <> (call_center_id IS NULL))
    );

    CREATE TABLE referral_commissions (
        id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        referrer_id    uuid NOT NULL REFERENCES referrers(id) ON DELETE RESTRICT,
        call_center_id uuid REFERENCES call_centers(id) ON DELETE RESTRICT,   -- set for agents: the center is paid
        business_id    uuid NOT NULL REFERENCES businesses(id) ON DELETE CASCADE,
        source         text NOT NULL,                  -- Paddle transaction or adjustment id
        kind           text NOT NULL CHECK (kind IN ('earned','reversed','manual')),
        base_amount    numeric(12,2) NOT NULL,         -- what the company paid, before tax
        pct            numeric(5,2) NOT NULL,
        amount         numeric(12,2) NOT NULL,         -- negative for a reversal
        currency       text NOT NULL DEFAULT 'USD',
        note           text,
        earned_at      timestamptz NOT NULL,
        payable_after  timestamptz NOT NULL,
        void           boolean NOT NULL DEFAULT false,
        payout_id      uuid REFERENCES referral_payouts(id) ON DELETE SET NULL,
        created_at     timestamptz NOT NULL DEFAULT now(),
        UNIQUE (source, kind)
    );
    CREATE INDEX referral_commissions_referrer ON referral_commissions (referrer_id, earned_at DESC);
    CREATE INDEX referral_commissions_center ON referral_commissions (call_center_id, earned_at DESC);
    """)


def downgrade():
    op.execute("""
    DROP TABLE referral_commissions; DROP TABLE referral_payouts;
    ALTER TABLE businesses DROP COLUMN referred_at; ALTER TABLE businesses DROP COLUMN referred_by;
    DROP TABLE referrers; DROP TABLE call_centers; DROP TABLE referral_settings;
    """)
