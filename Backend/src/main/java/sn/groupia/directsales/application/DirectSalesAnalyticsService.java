package sn.groupia.directsales.application;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sn.groupia.directsales.api.DirectSalesAnalytics;
import sn.groupia.organization.api.OrganizationAccess;
import sn.groupia.organization.api.OrganizationPermission;

@Service
@Transactional(readOnly = true)
class DirectSalesAnalyticsService implements DirectSalesAnalytics {
    private final JdbcTemplate jdbc;
    private final OrganizationAccess access;

    DirectSalesAnalyticsService(JdbcTemplate jdbc, OrganizationAccess access) {
        this.jdbc = jdbc;
        this.access = access;
    }

    @Override
    public List<MonthlyTotals> monthly(
            UUID organizationId, Instant fromInclusive, Instant toExclusive) {
        access.requirePermission(organizationId, OrganizationPermission.VIEW_ORDERS);
        return jdbc.query(
                """
                select to_char(d.payment_confirmed_at at time zone 'Africa/Dakar', 'YYYY-MM') as revenue_month,
                       count(*) as confirmed_orders, sum(d.goods_subtotal_xof) as goods_sales
                from direct_orders d
                where d.organization_id = ? and d.currency = 'XOF'
                  and d.status in ('PAYMENT_CONFIRMED','PREPARING','READY_FOR_PICKUP','READY_FOR_DISPATCH',
                                   'DISPATCHED','PICKED_UP','DELIVERED','COMPLETED')
                  and d.payment_confirmed_at >= ? and d.payment_confirmed_at < ?
                  and exists (select 1 from direct_order_verified_settlements s
                              where s.organization_id = d.organization_id and s.direct_order_id = d.id
                                and s.currency = d.currency and s.amount_xof = d.accepted_total_xof)
                group by 1 order by 1
                """,
                (rs, row) ->
                        new MonthlyTotals(
                                rs.getString("revenue_month"),
                                rs.getLong("confirmed_orders"),
                                rs.getBigDecimal("goods_sales")),
                organizationId,
                Timestamp.from(fromInclusive),
                Timestamp.from(toExclusive));
    }
}
