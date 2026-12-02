package sn.groupia.platform.api;

import io.swagger.v3.oas.annotations.media.Schema;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;

public final class PlatformViews {
    private PlatformViews() {}

    @Schema(name = "PlatformAdminAccess")
    public record Access(boolean allowed, boolean mfaRequired) {}

    @Schema(name = "PlatformOrganization")
    public record Organization(
            UUID id,
            String name,
            String status,
            Instant createdAt,
            String subscriptionStatus,
            Instant trialStartedAt,
            Instant trialEndsAt,
            Instant currentPeriodStart,
            Instant currentPeriodEnd,
            Instant nextPaidPeriodStart,
            long futurePaidPeriods,
            boolean cancelAtPeriodEnd) {}

    @Schema(name = "PlatformOrganizationPage")
    public record OrganizationPage(
            List<Organization> items, long total, int page, int size, Instant asOf) {}

    @Schema(name = "PlatformSubscriptionPeriod")
    public record PaidPeriod(
            UUID id,
            Instant start,
            Instant end,
            BigDecimal amount,
            String currency,
            Instant paidAt) {}

    @Schema(name = "PlatformOrganizationDetail")
    public record OrganizationDetail(
            Organization organization,
            List<PaidPeriod> recentPeriods,
            long totalPeriods,
            BigDecimal verifiedGrossRevenueXof,
            Instant asOf) {}

    @Schema(name = "PlatformOverview")
    public record Overview(
            Instant asOf,
            LocalDate from,
            LocalDate toExclusive,
            String timezone,
            long organizations,
            long activeOrganizations,
            long newOrganizations,
            long trialing,
            long paidActive,
            long expired,
            long suspended,
            long notProvisioned,
            BigDecimal verifiedGrossRevenueXof,
            BigDecimal cumulativeGrossRevenueXof,
            long verifiedPayments,
            long maturedTrialCohort,
            long convertedTrialCohort,
            BigDecimal mrrXof,
            String mrrUnavailableReason,
            BigDecimal netRevenueXof,
            String netRevenueUnavailableReason) {}

    @Schema(name = "PlatformRevenueMonth")
    public record RevenueMonth(
            String month, BigDecimal verifiedGrossRevenueXof, long verifiedPayments) {}

    @Schema(name = "PlatformSubscriptionAnalytics")
    public record Analytics(
            Instant asOf,
            LocalDate from,
            LocalDate toExclusive,
            String timezone,
            String currency,
            List<RevenueMonth> months) {}
}
