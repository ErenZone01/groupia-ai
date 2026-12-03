--liquibase formatted sql
--changeset groupia:067-central-order-directory dbms:postgresql
-- Owner-published merchant-only read contracts. Authorization is required by every consumer.
CREATE VIEW grouping_merchant_order_campaigns_v1 AS
SELECT organization_id, id, title FROM grouping_campaigns;

CREATE VIEW direct_merchant_order_directory_v1 AS
SELECT d.organization_id, d.id, d.order_number, d.status,
       CASE WHEN d.status IN ('CANCELLED','REFUND_PENDING','REFUNDED') THEN 'CANCELLED'
            WHEN d.status IN ('PAYMENT_CONFIRMED','PENDING_PAYMENT_INTEGRATION') THEN 'NOT_READY'
            WHEN d.status = 'COMPLETED' THEN CASE WHEN d.fulfillment_method='PICKUP' THEN 'PICKED_UP' ELSE 'DELIVERED' END
            ELSE d.status END AS fulfillment_status,
       d.fulfillment_method, d.currency, d.goods_subtotal_xof::numeric AS goods_subtotal,
       coalesce(d.accepted_total_xof,d.amount_before_shipping_xof)::numeric AS displayed_amount,
       d.shipping_quoted, d.placed_at,
       concat_ws(' ',d.customer_contact_snapshot->>'firstName',d.customer_contact_snapshot->>'lastName') AS customer_name,
       d.customer_contact_snapshot->>'phoneE164' AS customer_phone,
       (SELECT count(*) FROM direct_order_items i WHERE i.organization_id=d.organization_id AND i.order_id=d.id) AS item_count,
       ARRAY(SELECT DISTINCT i.product_id_snapshot FROM direct_order_items i WHERE i.organization_id=d.organization_id AND i.order_id=d.id ORDER BY i.product_id_snapshot LIMIT 3) AS preview_product_ids,
       (SELECT string_agg(concat_ws(' ',i.product_name_snapshot,i.sku_snapshot), ' ') FROM direct_order_items i WHERE i.organization_id=d.organization_id AND i.order_id=d.id) AS product_search
FROM direct_orders d;

--rollback DROP VIEW direct_merchant_order_directory_v1;
--rollback DROP VIEW grouping_merchant_order_campaigns_v1;
