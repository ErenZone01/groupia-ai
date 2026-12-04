package sn.groupia.directsales.api;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Tenant-authorized, aggregated goods sales only; never a merchant balance or net revenue. */
public interface DirectSalesAnalytics {
    List<MonthlyTotals> monthly(UUID organizationId, Instant fromInclusive, Instant toExclusive);

    record MonthlyTotals(String month, long confirmedOrders, BigDecimal goodsSales) {}
}
