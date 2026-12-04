--liquibase formatted sql

--changeset groupia:066-platform-supervision dbms:postgresql
-- Explicit, versioned, read-only module projections. See ADR in docs/architecture-platform-read-model.md.
CREATE VIEW organization_platform_directory_v1 AS
SELECT id, name, status, created_at FROM organizations;

CREATE VIEW payment_platform_subscription_receipts_v1 AS
SELECT p.id AS payment_id, p.organization_id, p.payment_request_id,
       p.confirmed_amount AS amount, p.confirmed_currency AS currency, p.confirmed_at,
       p.provider, p.provider_account_reference, p.provider_transaction_id
FROM payments p
JOIN payment_requests r ON r.id=p.payment_request_id AND r.organization_id=p.organization_id
WHERE p.status='SUCCEEDED' AND r.acceptance_status='CLOSED' AND r.settled_payment_id=p.id
  AND r.target_type='SUBSCRIPTION_INVOICE' AND r.purpose='SUBSCRIPTION_MONTHLY'
  AND p.confirmed_amount=r.expected_amount AND p.confirmed_currency=r.currency;

CREATE VIEW subscription_platform_accounts_v1 AS
SELECT id, organization_id, status, trial_started_at, trial_ends_at, trial_provenance,
       cancel_at_period_end, billing_timezone
FROM organization_subscriptions;

CREATE VIEW subscription_platform_periods_v1 AS
SELECT id, organization_id, subscription_id, period_start, period_end, amount, currency, paid_at
FROM subscription_periods WHERE status='PAID';

-- One immutable period per invoice, request and payment (unique keys added by 026).
-- Legacy periods without a verified invoice are intentionally excluded from revenue.
CREATE VIEW subscription_platform_receipts_v1 AS
SELECT h.id AS period_id, h.organization_id, h.period_start, h.period_end,
       h.amount, h.currency, p.confirmed_at AS paid_at
FROM subscription_periods h
JOIN subscription_invoices i ON i.id=h.subscription_invoice_id AND i.organization_id=h.organization_id
JOIN payment_platform_subscription_receipts_v1 p ON p.payment_id=h.payment_id
 AND p.organization_id=h.organization_id AND p.payment_request_id=h.payment_request_id
WHERE i.status='PAID' AND i.settled_payment_id=p.payment_id AND i.payment_request_id=p.payment_request_id
  AND h.amount=i.amount AND h.amount=p.amount AND h.currency=i.currency AND h.currency=p.currency
  AND h.period_start=i.period_start AND h.period_end=i.period_end AND h.paid_at=p.confirmed_at;

CREATE TABLE platform_admin_grants (
    user_id uuid PRIMARY KEY REFERENCES user_accounts(id),
    permission varchar(32) NOT NULL CHECK (permission='PLATFORM_READ'),
    granted_at timestamptz NOT NULL,
    revoked_at timestamptz,
    CHECK (revoked_at IS NULL OR revoked_at>=granted_at)
);
CREATE TABLE platform_admin_read_audit (
    id uuid PRIMARY KEY,
    actor_id uuid NOT NULL,
    action varchar(48) NOT NULL,
    target_id uuid,
    outcome varchar(16) NOT NULL CHECK(outcome IN ('ALLOWED','DENIED','RATE_LIMITED')),
    recorded_at timestamptz NOT NULL
);
CREATE INDEX ix_platform_admin_read_audit_time ON platform_admin_read_audit(recorded_at, id);
CREATE TABLE platform_admin_read_limits (
    actor_id uuid PRIMARY KEY,
    window_start timestamptz NOT NULL,
    attempts integer NOT NULL CHECK(attempts>0)
);

--changeset groupia:066-platform-audit-immutable dbms:postgresql splitStatements:false
CREATE FUNCTION protect_platform_read_audit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    RAISE EXCEPTION 'Platform access audit is append-only' USING ERRCODE='23514';
END;
$$;
--changeset groupia:066-platform-audit-trigger dbms:postgresql
CREATE TRIGGER platform_read_audit_history BEFORE UPDATE OR DELETE ON platform_admin_read_audit
FOR EACH ROW EXECUTE FUNCTION protect_platform_read_audit();
