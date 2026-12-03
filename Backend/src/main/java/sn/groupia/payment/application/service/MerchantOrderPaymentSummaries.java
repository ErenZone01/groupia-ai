package sn.groupia.payment.application.service;

import java.time.Instant;
import java.util.*;
import java.util.stream.Collectors;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import sn.groupia.organization.api.OrganizationAccess;
import sn.groupia.organization.api.OrganizationPermission;
import sn.groupia.payment.api.*;
import sn.groupia.payment.domain.model.Payment;
import sn.groupia.payment.domain.model.PaymentReview;
import sn.groupia.payment.domain.repository.PaymentDashboardStore;
import sn.groupia.payment.domain.service.PaymentDashboardPolicy;
import sn.groupia.payment.domain.service.PaymentRisk;
import sn.groupia.shared.api.ApiException;

@Service
@Transactional(readOnly = true)
class MerchantOrderPaymentSummaries implements MerchantOrderPayments {
    private final PaymentDashboardStore store;
    private final OrganizationAccess access;

    MerchantOrderPaymentSummaries(PaymentDashboardStore store, OrganizationAccess access) {
        this.store = store;
        this.access = access;
    }

    @Override
    public Map<PaymentTarget, Indicator> summarize(
            UUID organizationId, Set<PaymentTarget> orders, Instant at) {
        access.requirePermission(organizationId, OrganizationPermission.VIEW_ORDERS);
        if (orders == null
                || orders.size() > 50
                || at == null
                || orders.stream()
                        .anyMatch(
                                t ->
                                        t == null
                                                || (t.type() != PaymentTargetType.ORDER
                                                        && t.type()
                                                                != PaymentTargetType
                                                                        .DIRECT_ORDER))) {
            throw new ApiException(400, "INVALID_REQUEST", "Sélection de commandes invalide.");
        }
        if (orders.isEmpty()) return Map.of();
        var ids = orders.stream().map(PaymentTarget::id).collect(Collectors.toSet());
        var facts = store.facts(store.orderRequestIds(organizationId, ids));
        var attempts =
                facts.attempts().stream()
                        .collect(Collectors.groupingBy(Payment::getPaymentRequestId));
        var reviews =
                facts.reviews().stream()
                        .collect(Collectors.groupingBy(PaymentReview::getPaymentRequestId));
        var result = new HashMap<PaymentTarget, Indicator>();
        for (var request : facts.requests()) {
            if (!organizationId.equals(request.getOrganizationId())
                    || !orders.contains(request.getTarget())) continue;
            var risk =
                    PaymentRisk.reasons(
                            request,
                            attempts.getOrDefault(request.getId(), List.of()),
                            reviews.getOrDefault(request.getId(), List.of()));
            var status = PaymentDashboardPolicy.classify(request, risk, at).status();
            // An obsolete assessment is not a current debt, but its unresolved financial incident
            // must remain visible.
            if (request.getAcceptanceStatus() == AcceptanceStatus.SUPERSEDED
                    && status != PaymentOperationalStatus.REVIEW_REQUIRED) continue;
            var prior = result.getOrDefault(request.getTarget(), new Indicator(null, null));
            result.put(
                    request.getTarget(),
                    request.getPurpose() == PaymentPurpose.SHIPPING_BALANCE
                            ? new Indicator(prior.initial(), merge(prior.shipping(), status))
                            : new Indicator(merge(prior.initial(), status), prior.shipping()));
        }
        return Map.copyOf(result);
    }

    private static PaymentOperationalStatus merge(
            PaymentOperationalStatus first, PaymentOperationalStatus next) {
        if (first == null || first == next) return next;
        if (first == PaymentOperationalStatus.REVIEW_REQUIRED
                || next == PaymentOperationalStatus.REVIEW_REQUIRED)
            return PaymentOperationalStatus.REVIEW_REQUIRED;
        if (first == PaymentOperationalStatus.PENDING || next == PaymentOperationalStatus.PENDING)
            return PaymentOperationalStatus.PENDING;
        if (first == PaymentOperationalStatus.TERMINAL_UNPAID
                || next == PaymentOperationalStatus.TERMINAL_UNPAID)
            return PaymentOperationalStatus.TERMINAL_UNPAID;
        return PaymentOperationalStatus.SETTLED;
    }
}
