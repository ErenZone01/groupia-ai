package sn.groupia;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Transactional;
import sn.groupia.directsales.api.DirectSalesAnalytics;
import sn.groupia.organization.api.OrganizationPermission;
import sn.groupia.organization.application.service.OrganizationAuthorization;
import sn.groupia.shared.api.ApiException;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
@Transactional
class DirectSalesAnalyticsIntegrationTests {
    @Autowired JdbcTemplate jdbc;
    @Autowired DirectSalesAnalytics analytics;
    @MockitoBean OrganizationAuthorization access;

    @Test
    void includesOnlyVerifiedAcceptedGoodsAtConfirmationDateAndPreservesCountsAcrossFulfillment() {
        jdbc.execute(
                "CREATE TEMP TABLE direct_orders ON COMMIT DROP AS SELECT * FROM public.direct_orders WITH NO DATA");
        jdbc.execute(
                "CREATE TEMP TABLE direct_order_verified_settlements ON COMMIT DROP AS SELECT * FROM public.direct_order_verified_settlements WITH NO DATA");
        var org = UUID.randomUUID();
        insert(org, "PAYMENT_CONFIRMED", "2026-09-01T00:00:00Z", 1000, true, false);
        insert(org, "PREPARING", "2026-09-30T23:59:59Z", 2000, true, false);
        insert(org, "COMPLETED", "2026-10-01T00:00:00Z", 4000, true, false);
        insert(org, "PAYMENT_CONFIRMED", "2026-08-31T23:59:59Z", 9000, true, false);
        insert(org, "PAYMENT_CONFIRMED", "2026-11-01T00:00:00Z", 9000, true, false);
        insert(org, "PAYMENT_CONFIRMED", "2026-10-01T00:00:00Z", 9000, false, false);
        insert(org, "PAYMENT_CONFIRMED", "2026-10-01T00:00:00Z", 9000, true, true);
        insert(org, "PENDING_PAYMENT_INTEGRATION", "2026-10-01T00:00:00Z", 9000, true, false);
        insert(org, "CANCELLED", "2026-10-01T00:00:00Z", 9000, true, false);
        insert(org, "REFUNDED", "2026-10-01T00:00:00Z", 9000, true, false);
        insert(UUID.randomUUID(), "PAYMENT_CONFIRMED", "2026-10-01T00:00:00Z", 9000, true, false);
        var from = Instant.parse("2026-09-01T00:00:00Z");
        var to = Instant.parse("2026-11-01T00:00:00Z");
        var result = analytics.monthly(org, from, to);
        verify(access).requirePermission(org, OrganizationPermission.VIEW_ORDERS);
        assertThat(result).hasSize(2);
        assertThat(result.get(0).month()).isEqualTo("2026-09");
        assertThat(result.get(0).confirmedOrders()).isEqualTo(2);
        assertThat(result.get(0).goodsSales()).isEqualByComparingTo("3000");
        assertThat(result.get(1).goodsSales()).isEqualByComparingTo("4000");
        assertThat(result.get(1).confirmedOrders()).isEqualTo(1);
        jdbc.update("update direct_orders set status='COMPLETED' where status='PREPARING'");
        // Duplicate evidence cannot duplicate an order in an aggregate (EXISTS, not a multiplying
        // join).
        jdbc.execute(
                "insert into direct_order_verified_settlements select * from direct_order_verified_settlements");
        assertThat(analytics.monthly(org, from, to)).containsExactlyElementsOf(result);
    }

    @Test
    void requiresPermissionBeforeReadingDirectSales() {
        var org = UUID.randomUUID();
        doThrow(new ApiException(403, "FORBIDDEN", "Accès refusé."))
                .when(access)
                .requirePermission(org, OrganizationPermission.VIEW_ORDERS);
        assertThatThrownBy(() -> analytics.monthly(org, Instant.EPOCH, Instant.now()))
                .isInstanceOf(ApiException.class)
                .extracting("status")
                .isEqualTo(403);
    }

    private void insert(
            UUID org, String status, String date, long goods, boolean verified, boolean mismatch) {
        var id = UUID.randomUUID();
        jdbc.update(
                """
                insert into direct_orders(id,organization_id,status,currency,payment_confirmed_at,
                    goods_subtotal_xof,platform_fee_xof,shipping_fee_xof,accepted_total_xof,placed_at)
                values (?, ?, ?, 'XOF', ?, ?, 300, 9000, ?, '2020-01-01T00:00:00Z')
                """,
                id,
                org,
                status,
                Timestamp.from(Instant.parse(date)),
                goods,
                goods + 9300);
        if (verified)
            jdbc.update(
                    "insert into direct_order_verified_settlements(organization_id,direct_order_id,currency,amount_xof) values (?,?,'XOF',?)",
                    org,
                    id,
                    goods + 9300 + (mismatch ? 1 : 0));
    }
}
