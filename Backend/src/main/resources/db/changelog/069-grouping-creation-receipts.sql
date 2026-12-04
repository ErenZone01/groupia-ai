--liquibase formatted sql
--changeset groupia:069-grouping-creation-receipts dbms:postgresql
-- Additive journal. No existing campaign or historical commercial value is modified.
CREATE TABLE grouping_creation_receipts (
    organization_id UUID NOT NULL,
    request_id UUID NOT NULL,
    campaign_id UUID NOT NULL,
    request_fingerprint VARCHAR(64) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL,
    PRIMARY KEY (organization_id, request_id),
    CONSTRAINT uk_grouping_creation_campaign UNIQUE (campaign_id),
    CONSTRAINT fk_grouping_creation_campaign FOREIGN KEY (organization_id, campaign_id)
        REFERENCES grouping_campaigns (organization_id, id),
    CONSTRAINT ck_grouping_creation_fingerprint CHECK (request_fingerprint ~ '^[0-9a-f]{64}$')
);
