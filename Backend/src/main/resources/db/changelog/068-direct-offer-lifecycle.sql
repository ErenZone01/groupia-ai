--liquibase formatted sql
--changeset groupia:068-direct-offer-lifecycle dbms:postgresql
ALTER TABLE direct_offers
    ADD COLUMN was_published BOOLEAN,
    ADD COLUMN archived BOOLEAN NOT NULL DEFAULT false,
    ADD CONSTRAINT ck_direct_offer_archived_visibility CHECK (NOT (archived AND published));
-- Unpublished legacy offers have no reliable publication history. Keep it unknown.
UPDATE direct_offers SET was_published = true WHERE published = true;
ALTER TABLE direct_offers ALTER COLUMN was_published SET DEFAULT false;

-- Immutable creation receipt: replay never reapplies stock, price or publication changes.
ALTER TABLE direct_offers
    ADD COLUMN creation_request_id UUID,
    ADD COLUMN creation_request_fingerprint VARCHAR(64),
    ADD CONSTRAINT ck_direct_offer_creation_receipt CHECK (
        (creation_request_id IS NULL) = (creation_request_fingerprint IS NULL));
CREATE INDEX ix_direct_offer_creation_request ON direct_offers (organization_id, creation_request_id)
    WHERE creation_request_id IS NOT NULL;
