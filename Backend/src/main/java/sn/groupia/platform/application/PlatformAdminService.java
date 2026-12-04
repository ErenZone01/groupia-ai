package sn.groupia.platform.application;

import java.math.BigDecimal;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.function.Supplier;
import org.springframework.jdbc.core.namedparam.MapSqlParameterSource;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import sn.groupia.platform.api.PlatformViews.*;
import sn.groupia.shared.api.ApiException;

@Service
public class PlatformAdminService {
    private static final ZoneId ZONE = ZoneId.of("Africa/Dakar");
    private final NamedParameterJdbcTemplate jdbc;
    private final PlatformAdminAccess access;
    private final Clock clock;
    private final TransactionTemplate snapshot;

    public PlatformAdminService(
            NamedParameterJdbcTemplate jdbc,
            PlatformAdminAccess access,
            Clock clock,
            PlatformTransactionManager transactions) {
        this.jdbc = jdbc;
        this.access = access;
        this.clock = clock;
        this.snapshot = new TransactionTemplate(transactions);
        snapshot.setReadOnly(true);
        snapshot.setIsolationLevel(TransactionDefinition.ISOLATION_REPEATABLE_READ);
        snapshot.setTimeout(15);
    }

    private <T> T read(String action, UUID target, Supplier<T> query) {
        access.require(action, target);
        return snapshot.execute(ignored -> query.get());
    }

    // Read contracts published by the owning modules; no private table joins here.
    private static final String DIRECTORY =
            """
            WITH periods AS (
              SELECT organization_id,
                min(period_start) FILTER(WHERE period_start<=:asOf AND period_end>:asOf) current_start,
                max(period_end) FILTER(WHERE period_start<=:asOf AND period_end>:asOf) current_end,
                min(period_start) FILTER(WHERE period_start>:asOf) next_start,
                count(*) FILTER(WHERE period_start>:asOf) future_count,
                max(period_end) FILTER(WHERE period_end<=:asOf) last_end
              FROM subscription_platform_periods_v1 WHERE paid_at<=:asOf GROUP BY organization_id
            ), directory AS (
              SELECT o.*, s.trial_started_at, s.trial_ends_at,
                coalesce(s.cancel_at_period_end,false) cancel_at_period_end,
                p.current_start,p.current_end,p.next_start,coalesce(p.future_count,0) future_count,
                coalesce(p.current_end,greatest(s.trial_ends_at,p.last_end)) due_at,
                CASE WHEN s.id IS NULL THEN 'NOT_PROVISIONED'
                  WHEN s.status='SUSPENDED' THEN 'SUSPENDED'
                  WHEN p.current_end IS NOT NULL THEN 'ACTIVE'
                  WHEN s.trial_ends_at>:asOf THEN 'TRIALING'
                  ELSE 'PAST_DUE' END subscription_status
              FROM organization_platform_directory_v1 o
              LEFT JOIN subscription_platform_accounts_v1 s ON s.organization_id=o.id
              LEFT JOIN periods p ON p.organization_id=o.id
              WHERE o.created_at<=:asOf
            )
            """;

    public OrganizationPage organizations(
            String query,
            String status,
            String subscriptionStatus,
            LocalDate dueBefore,
            int page,
            int size) {
        return read(
                "ORGANIZATIONS",
                null,
                () -> {
                    validatePage(page, size);
                    var organizationState = filter(status, Set.of("ACTIVE", "ARCHIVED"));
                    var subscriptionState =
                            filter(
                                    subscriptionStatus,
                                    Set.of(
                                            "TRIALING",
                                            "ACTIVE",
                                            "PAST_DUE",
                                            "SUSPENDED",
                                            "NOT_PROVISIONED"));
                    var term = query == null ? "" : query.strip();
                    if (term.length() > 160) throw badFilter();
                    var now = clock.instant();
                    if (dueBefore != null
                            && (dueBefore.isBefore(LocalDate.of(2000, 1, 1))
                                    || dueBefore.isAfter(
                                            LocalDate.now(clock.withZone(ZONE)).plusYears(2))))
                        throw badFilter();
                    var params =
                            params(now)
                                    .addValue("query", term)
                                    .addValue("status", organizationState)
                                    .addValue("subscriptionStatus", subscriptionState)
                                    .addValue("limit", size)
                                    .addValue("offset", (long) page * size);
                    String where =
                            """
                    WHERE (:query='' OR position(lower(:query) in lower(name))>0 OR id::text=:query)
                    AND (:status='' OR status=:status)
                    AND (:subscriptionStatus='' OR subscription_status=:subscriptionStatus)
                    """;
                    if (dueBefore != null) {
                        params.addValue(
                                "dueBefore",
                                Timestamp.from(
                                        dueBefore.plusDays(1).atStartOfDay(ZONE).toInstant()));
                        where += " AND due_at<:dueBefore";
                    }
                    var total =
                            jdbc.queryForObject(
                                    DIRECTORY + "SELECT count(*) FROM directory " + where,
                                    params,
                                    Long.class);
                    var rows =
                            jdbc.query(
                                    DIRECTORY
                                            + "SELECT * FROM directory "
                                            + where
                                            + " ORDER BY created_at DESC,id DESC LIMIT :limit OFFSET :offset",
                                    params,
                                    (rs, index) -> organization(rs));
                    return new OrganizationPage(rows, total == null ? 0 : total, page, size, now);
                });
    }

    public OrganizationDetail organization(UUID id) {
        return read(
                "ORGANIZATION_DETAIL",
                id,
                () -> {
                    var now = clock.instant();
                    var params = params(now).addValue("id", id);
                    var rows =
                            jdbc.query(
                                    DIRECTORY + "SELECT * FROM directory WHERE id=:id",
                                    params,
                                    (rs, index) -> organization(rs));
                    if (rows.isEmpty())
                        throw new ApiException(
                                404, "PLATFORM_ORGANIZATION_NOT_FOUND", "Boutique introuvable.");
                    var periods =
                            jdbc.query(
                                    """
                    SELECT * FROM subscription_platform_periods_v1 WHERE organization_id=:id AND paid_at<=:asOf
                    ORDER BY period_start DESC,id DESC LIMIT 20
                    """,
                                    params,
                                    (rs, index) ->
                                            new PaidPeriod(
                                                    rs.getObject("id", UUID.class),
                                                    instant(rs, "period_start"),
                                                    instant(rs, "period_end"),
                                                    rs.getBigDecimal("amount"),
                                                    rs.getString("currency"),
                                                    instant(rs, "paid_at")));
                    var total =
                            jdbc.queryForObject(
                                    """
                    SELECT count(*) FROM subscription_platform_periods_v1 WHERE organization_id=:id AND paid_at<=:asOf
                    """,
                                    params,
                                    Long.class);
                    var revenue =
                            jdbc.queryForObject(
                                    """
                    SELECT coalesce(sum(amount),0) FROM subscription_platform_receipts_v1
                    WHERE organization_id=:id AND paid_at<=:asOf
                    """,
                                    params,
                                    BigDecimal.class);
                    return new OrganizationDetail(
                            rows.getFirst(), periods, total == null ? 0 : total, revenue, now);
                });
    }

    public Overview overview(LocalDate from, LocalDate to) {
        return read(
                "OVERVIEW",
                null,
                () -> {
                    var range = range(from, to);
                    var params = range.params();
                    var totals =
                            jdbc.queryForMap(
                                    DIRECTORY
                                            + """
                    SELECT count(*) organizations,
                      count(*) FILTER(WHERE status='ACTIVE') active_organizations,
                      count(*) FILTER(WHERE created_at>=:from AND created_at<:to) new_organizations,
                      count(*) FILTER(WHERE subscription_status='TRIALING') trialing,
                      count(*) FILTER(WHERE subscription_status='ACTIVE') paid_active,
                      count(*) FILTER(WHERE subscription_status='PAST_DUE') expired,
                      count(*) FILTER(WHERE subscription_status='SUSPENDED') suspended,
                      count(*) FILTER(WHERE subscription_status='NOT_PROVISIONED') not_provisioned
                    FROM directory
                    """,
                                    params);
                    var revenue =
                            jdbc.queryForMap(
                                    """
                    SELECT coalesce(sum(amount) FILTER(WHERE paid_at>=:from AND paid_at<:to),0) period_revenue,
                      coalesce(sum(amount),0) cumulative_revenue,
                      count(*) FILTER(WHERE paid_at>=:from AND paid_at<:to) verified_payments
                    FROM subscription_platform_receipts_v1 WHERE paid_at<=:asOf
                    """,
                                    params);
                    var cohort =
                            jdbc.queryForMap(
                                    """
                    SELECT count(*) denominator,
                      count(*) FILTER(WHERE EXISTS(SELECT 1 FROM subscription_platform_receipts_v1 r
                        WHERE r.organization_id=s.organization_id AND r.paid_at<=:asOf)) numerator
                    FROM subscription_platform_accounts_v1 s
                    WHERE s.trial_started_at>=:from AND s.trial_started_at<:to AND s.trial_ends_at<=:asOf
                    """,
                                    params);
                    return new Overview(
                            range.now(),
                            range.from(),
                            range.to(),
                            ZONE.getId(),
                            count(totals, "organizations"),
                            count(totals, "active_organizations"),
                            count(totals, "new_organizations"),
                            count(totals, "trialing"),
                            count(totals, "paid_active"),
                            count(totals, "expired"),
                            count(totals, "suspended"),
                            count(totals, "not_provisioned"),
                            (BigDecimal) revenue.get("period_revenue"),
                            (BigDecimal) revenue.get("cumulative_revenue"),
                            count(revenue, "verified_payments"),
                            count(cohort, "denominator"),
                            count(cohort, "numerator"),
                            null,
                            "ONE_OFF_PREPAID_PERIODS_NOT_RECURRING_CONTRACTS",
                            null,
                            "NO_AUTHORITATIVE_SAAS_REFUND_AGGREGATE");
                });
    }

    public Analytics analytics(LocalDate from, LocalDate to, String interval) {
        return read(
                "SUBSCRIPTION_ANALYTICS",
                null,
                () -> {
                    if (!"MONTH".equals(interval)) throw badFilter();
                    var range = range(from, to);
                    var totals =
                            jdbc.query(
                                    """
                    SELECT to_char(paid_at AT TIME ZONE 'Africa/Dakar','YYYY-MM') AS revenue_month,
                      sum(amount) AS revenue,count(*) AS payments
                    FROM subscription_platform_receipts_v1
                    WHERE paid_at>=:from AND paid_at<:to AND paid_at<=:asOf
                    GROUP BY 1 ORDER BY 1
                    """,
                                    range.params(),
                                    (rs, index) ->
                                            new RevenueMonth(
                                                    rs.getString("revenue_month"),
                                                    rs.getBigDecimal("revenue"),
                                                    rs.getLong("payments")));
                    var byMonth = new HashMap<String, RevenueMonth>();
                    totals.forEach(m -> byMonth.put(m.month(), m));
                    var months = new ArrayList<RevenueMonth>();
                    var last = YearMonth.from(range.to().minusDays(1));
                    for (var month = YearMonth.from(range.from());
                            !month.isAfter(last);
                            month = month.plusMonths(1)) {
                        months.add(
                                byMonth.getOrDefault(
                                        month.toString(),
                                        new RevenueMonth(month.toString(), BigDecimal.ZERO, 0)));
                    }
                    return new Analytics(
                            range.now(), range.from(), range.to(), ZONE.getId(), "XOF", months);
                });
    }

    private record Range(Instant now, LocalDate from, LocalDate to, MapSqlParameterSource params) {}

    private Range range(LocalDate from, LocalDate to) {
        var now = clock.instant();
        var today = now.atZone(ZONE).toLocalDate();
        var first = from == null ? today.withDayOfMonth(1).minusMonths(11) : from;
        var end = to == null ? today.plusDays(1) : to;
        if (!first.isBefore(end)
                || first.isBefore(LocalDate.of(2000, 1, 1))
                || end.isAfter(today.plusDays(1))
                || ChronoUnit.DAYS.between(first, end) > 366) throw badFilter();
        return new Range(
                now,
                first,
                end,
                params(now)
                        .addValue("from", Timestamp.from(first.atStartOfDay(ZONE).toInstant()))
                        .addValue("to", Timestamp.from(end.atStartOfDay(ZONE).toInstant())));
    }

    private static MapSqlParameterSource params(Instant now) {
        return new MapSqlParameterSource("asOf", Timestamp.from(now));
    }

    private static long count(Map<String, Object> row, String key) {
        return ((Number) row.get(key)).longValue();
    }

    private static void validatePage(int page, int size) {
        if (page < 0 || page > 100000 || size < 1 || size > 50) throw badFilter();
    }

    private static String filter(String value, Set<String> allowed) {
        var result = value == null ? "" : value.strip();
        if (!result.isEmpty() && !allowed.contains(result)) throw badFilter();
        return result;
    }

    private static ApiException badFilter() {
        return new ApiException(
                400,
                "PLATFORM_FILTER_INVALID",
                "Vérifiez les filtres, la période et la pagination.");
    }

    private static Instant instant(ResultSet rs, String field) throws SQLException {
        var value = rs.getTimestamp(field);
        return value == null ? null : value.toInstant();
    }

    private static Organization organization(ResultSet rs) throws SQLException {
        return new Organization(
                rs.getObject("id", UUID.class),
                rs.getString("name"),
                rs.getString("status"),
                instant(rs, "created_at"),
                rs.getString("subscription_status"),
                instant(rs, "trial_started_at"),
                instant(rs, "trial_ends_at"),
                instant(rs, "current_start"),
                instant(rs, "current_end"),
                instant(rs, "next_start"),
                rs.getLong("future_count"),
                rs.getBoolean("cancel_at_period_end"));
    }
}
