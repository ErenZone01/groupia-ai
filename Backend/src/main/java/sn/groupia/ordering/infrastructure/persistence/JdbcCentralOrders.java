package sn.groupia.ordering.infrastructure.persistence;

import java.sql.Array;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.util.*;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Repository;
import sn.groupia.ordering.application.query.CentralOrderReadModel;

@Repository
class JdbcCentralOrders implements CentralOrderReadModel {
    private final NamedParameterJdbcTemplate jdbc;

    JdbcCentralOrders(NamedParameterJdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    private static final String SOURCE =
            """
            with source as (
              select 'GROUPING' as type, o.id, o.order_number, o.campaign_id, c.title as campaign_title,
                     concat_ws(' ',o.customer_contact_snapshot->>'firstName',o.customer_contact_snapshot->>'lastName') as customer_name,
                     o.customer_contact_snapshot->>'phoneE164' as customer_phone,
                     o.status as commercial_status, o.fulfillment_status, 'PICKUP' as fulfillment_method,
                     o.goods_subtotal, o.initial_amount_due as amount, 'INITIAL' as amount_scope, o.currency, o.placed_at,
                     (select count(*) from order_items i where i.organization_id=o.organization_id and i.order_id=o.id) as item_count,
                     array(select distinct i.product_id_snapshot from order_items i where i.organization_id=o.organization_id and i.order_id=o.id order by i.product_id_snapshot limit 3) as preview_product_ids,
                     (select string_agg(concat_ws(' ',i.product_name_snapshot,i.sku_snapshot),' ') from order_items i where i.organization_id=o.organization_id and i.order_id=o.id) as product_search
              from orders o left join grouping_merchant_order_campaigns_v1 c on c.organization_id=o.organization_id and c.id=o.campaign_id
              where o.organization_id=:organizationId and o.placed_at<=:at
              union all
              select 'DIRECT',d.id,d.order_number,null::uuid,null::text,d.customer_name,d.customer_phone,
                     d.status,d.fulfillment_status,d.fulfillment_method,d.goods_subtotal,d.displayed_amount,
                     case when d.shipping_quoted then 'TOTAL' else 'BEFORE_SHIPPING' end,
                     d.currency,d.placed_at,d.item_count,d.preview_product_ids,d.product_search
              from direct_merchant_order_directory_v1 d where d.organization_id=:organizationId and d.placed_at<=:at
            ), matching as (select * from source where 1=1
            """;

    @Override
    public Result search(
            UUID organizationId,
            String type,
            String query,
            String status,
            String fulfillment,
            UUID campaignId,
            Instant from,
            Instant to,
            Instant asOf,
            int page,
            int size) {
        var parameters =
                new MapSqlParameterSource("organizationId", organizationId)
                        .addValue("at", Timestamp.from(asOf))
                        .addValue("size", size)
                        .addValue("offset", (long) page * size);
        var filter = new StringBuilder();
        if (!query.isEmpty()) {
            filter.append(
                    " and position(lower(:query) in lower(concat_ws(' ',order_number,customer_name,customer_phone,campaign_title,product_search)))>0");
            parameters.addValue("query", query);
        }
        if (status != null) {
            filter.append(" and commercial_status=:status");
            parameters.addValue("status", status);
        }
        if (fulfillment != null) {
            filter.append(" and fulfillment_status=:fulfillment");
            parameters.addValue("fulfillment", fulfillment);
        }
        if (campaignId != null) {
            filter.append(" and campaign_id=:campaignId");
            parameters.addValue("campaignId", campaignId);
        }
        if (from != null) {
            filter.append(" and placed_at>=:from");
            parameters.addValue("from", Timestamp.from(from));
        }
        if (to != null) {
            filter.append(" and placed_at<:to");
            parameters.addValue("to", Timestamp.from(to));
        }
        String cte = SOURCE + filter + ") ";
        var counts =
                jdbc.queryForObject(
                        cte
                                + "select count(*) filter(where type='GROUPING'), count(*) filter(where type='DIRECT') from matching",
                        parameters,
                        (rs, row) -> new long[] {rs.getLong(1), rs.getLong(2)});
        String typeFilter = type == null ? "" : " where type=:type";
        parameters.addValue("type", type);
        var items =
                jdbc.query(
                        cte
                                + "select * from matching"
                                + typeFilter
                                + " order by placed_at desc,type asc,id desc limit :size offset :offset",
                        parameters,
                        (rs, row) ->
                                new Row(
                                        rs.getString("type"),
                                        rs.getObject("id", UUID.class),
                                        rs.getString("order_number"),
                                        rs.getObject("campaign_id", UUID.class),
                                        rs.getString("campaign_title"),
                                        rs.getString("customer_name"),
                                        rs.getString("customer_phone"),
                                        rs.getString("commercial_status"),
                                        rs.getString("fulfillment_status"),
                                        rs.getString("fulfillment_method"),
                                        rs.getBigDecimal("goods_subtotal"),
                                        rs.getBigDecimal("amount"),
                                        rs.getString("amount_scope"),
                                        rs.getString("currency"),
                                        rs.getTimestamp("placed_at").toInstant(),
                                        rs.getInt("item_count"),
                                        ids(rs.getArray("preview_product_ids"))));
        long total =
                type == null
                        ? counts[0] + counts[1]
                        : type.equals("GROUPING") ? counts[0] : counts[1];
        return new Result(items, total, counts[0], counts[1]);
    }

    private static List<UUID> ids(Array value) throws SQLException {
        if (value == null) return List.of();
        try {
            return Arrays.stream((Object[]) value.getArray())
                    .map(id -> UUID.fromString(id.toString()))
                    .toList();
        } finally {
            value.free();
        }
    }
}
