package sn.groupia.ordering.application.service;

import java.time.*;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;
import sn.groupia.ordering.api.dto.CentralOrderPage;
import sn.groupia.ordering.application.query.CentralOrderReadModel;
import sn.groupia.organization.api.OrganizationAccess;
import sn.groupia.organization.api.OrganizationPermission;
import sn.groupia.payment.api.MerchantOrderPayments;
import sn.groupia.payment.api.PaymentTarget;
import sn.groupia.shared.api.ApiException;

@Service
public class CentralOrdersService {
    private static final Set<String> STATUSES =
            Set.of(
                    "PENDING_PAYMENT",
                    "CONFIRMED",
                    "EXPIRED",
                    "CANCELLED",
                    "COMPLETED",
                    "REFUND_PENDING",
                    "REFUNDED",
                    "PENDING_PAYMENT_INTEGRATION",
                    "PAYMENT_CONFIRMED",
                    "PREPARING",
                    "READY_FOR_PICKUP",
                    "READY_FOR_DISPATCH",
                    "DISPATCHED",
                    "PICKED_UP",
                    "DELIVERED");
    private static final Set<String> FULFILLMENT =
            Set.of(
                    "NOT_READY",
                    "PREPARING",
                    "READY_FOR_PICKUP",
                    "READY_FOR_DISPATCH",
                    "DISPATCHED",
                    "PICKED_UP",
                    "DELIVERED",
                    "CANCELLED");
    private static final ZoneId DAKAR = ZoneId.of("Africa/Dakar");
    private final CentralOrderReadModel orders;
    private final OrganizationAccess access;
    private final MerchantOrderPayments payments;
    private final Clock clock;

    CentralOrdersService(
            CentralOrderReadModel orders,
            OrganizationAccess access,
            MerchantOrderPayments payments,
            Clock clock) {
        this.orders = orders;
        this.access = access;
        this.payments = payments;
        this.clock = clock;
    }

    @Transactional(readOnly = true, isolation = Isolation.REPEATABLE_READ, timeout = 15)
    public CentralOrderPage list(
            UUID organizationId,
            String type,
            String query,
            String status,
            String fulfillment,
            UUID campaignId,
            LocalDate from,
            LocalDate to,
            int page,
            int size) {
        access.requirePermission(organizationId, OrganizationPermission.VIEW_ORDERS);
        Instant at = clock.instant().truncatedTo(ChronoUnit.MICROS);
        if (page < 0
                || page > 10000
                || size < 1
                || size > 50
                || (query != null && query.length() > 160)
                || (type != null && !Set.of("DIRECT", "GROUPING").contains(type))
                || (status != null && !STATUSES.contains(status))
                || (fulfillment != null && !FULFILLMENT.contains(fulfillment))
                || (from != null && to != null && !from.isBefore(to))
                || (to != null && to.isAfter(at.atZone(DAKAR).toLocalDate().plusDays(1)))) {
            throw new ApiException(400, "INVALID_REQUEST", "Filtres ou pagination invalides.");
        }
        var result =
                orders.search(
                        organizationId,
                        type,
                        query == null ? "" : query.strip(),
                        status,
                        fulfillment,
                        campaignId,
                        from == null ? null : from.atStartOfDay(DAKAR).toInstant(),
                        to == null ? null : to.atStartOfDay(DAKAR).toInstant(),
                        at,
                        page,
                        size);
        var targets =
                result.items().stream()
                        .map(CentralOrdersService::target)
                        .collect(Collectors.toSet());
        var indicators = payments.summarize(organizationId, targets, at);
        var items =
                result.items().stream()
                        .map(
                                row -> {
                                    var payment =
                                            indicators.getOrDefault(
                                                    target(row),
                                                    new MerchantOrderPayments.Indicator(
                                                            null, null));
                                    return new CentralOrderPage.Item(
                                            row.type(),
                                            row.id(),
                                            row.orderNumber(),
                                            row.campaignId(),
                                            row.campaignTitle(),
                                            row.customerName(),
                                            row.customerPhone(),
                                            row.commercialStatus(),
                                            row.fulfillmentStatus(),
                                            row.fulfillmentMethod(),
                                            payment.initial(),
                                            payment.shipping(),
                                            row.goodsSubtotal(),
                                            row.amount(),
                                            row.amountScope(),
                                            row.currency(),
                                            row.placedAt(),
                                            row.itemCount(),
                                            row.previewProductIds());
                                })
                        .toList();
        return new CentralOrderPage(
                items,
                page,
                size,
                result.totalElements(),
                (result.totalElements() + size - 1) / size,
                result.groupingCount(),
                result.directCount(),
                at);
    }

    private static PaymentTarget target(CentralOrderReadModel.Row row) {
        return row.type().equals("DIRECT")
                ? PaymentTarget.directOrder(row.id())
                : PaymentTarget.order(row.id());
    }
}
