package sn.groupia.payment.application.service;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.*;
import org.junit.jupiter.api.Test;
import sn.groupia.organization.api.*;
import sn.groupia.payment.api.*;
import sn.groupia.payment.domain.model.*;
import sn.groupia.payment.domain.repository.PaymentDashboardStore;
import sn.groupia.shared.api.ApiException;

class MerchantOrderPaymentSummariesTests {
    final PaymentDashboardStore store = mock(PaymentDashboardStore.class);
    final OrganizationAccess access = mock(OrganizationAccess.class);
    final MerchantOrderPaymentSummaries service = new MerchantOrderPaymentSummaries(store, access);
    final UUID org = UUID.randomUUID(), id = UUID.randomUUID();
    final Instant at = Instant.parse("2026-12-01T12:00:00Z");

    @Test
    void bulkSummaryPreservesTypeIdentityAndSeparatesTransportFromInitialPayment() {
        var group =
                request(
                        PaymentTarget.order(id),
                        PaymentPurpose.INITIAL_ORDER,
                        AcceptanceStatus.OPEN);
        var direct =
                request(
                        PaymentTarget.directOrder(id),
                        PaymentPurpose.DIRECT_ORDER_INITIAL,
                        AcceptanceStatus.CANCELLED);
        var shipping =
                request(
                        PaymentTarget.order(id),
                        PaymentPurpose.SHIPPING_BALANCE,
                        AcceptanceStatus.OPEN);
        when(shipping.getExpiresAt()).thenReturn(at.minusSeconds(1));
        facts(List.of(group, direct, shipping), List.of(), List.of());
        var result = service.summarize(org, Set.of(group.getTarget(), direct.getTarget()), at);
        assertThat(result.get(group.getTarget()))
                .isEqualTo(
                        new MerchantOrderPayments.Indicator(
                                PaymentOperationalStatus.PENDING,
                                PaymentOperationalStatus.TERMINAL_UNPAID));
        assertThat(result.get(direct.getTarget()))
                .isEqualTo(
                        new MerchantOrderPayments.Indicator(
                                PaymentOperationalStatus.TERMINAL_UNPAID, null));
        verify(store, times(1)).orderRequestIds(org, Set.of(id));
        verify(store, times(1)).facts(anyList());
    }

    @Test
    void missingCanonicalEvidenceIsNeverReportedAsSettledAndSupersededIncidentsStayVisible() {
        var initial =
                request(
                        PaymentTarget.order(id),
                        PaymentPurpose.INITIAL_ORDER,
                        AcceptanceStatus.CLOSED);
        when(initial.getSettledPaymentId()).thenReturn(UUID.randomUUID());
        var obsolete =
                request(
                        PaymentTarget.order(id),
                        PaymentPurpose.SHIPPING_BALANCE,
                        AcceptanceStatus.SUPERSEDED);
        facts(List.of(initial, obsolete), List.of(), List.of());
        assertThat(service.summarize(org, Set.of(initial.getTarget()), at).get(initial.getTarget()))
                .isEqualTo(
                        new MerchantOrderPayments.Indicator(
                                PaymentOperationalStatus.REVIEW_REQUIRED, null));
        var review = mock(PaymentReview.class);
        UUID obsoleteId = obsolete.getId();
        when(review.getPaymentRequestId()).thenReturn(obsoleteId);
        when(review.getStatus()).thenReturn(PaymentReviewStatus.OPEN);
        facts(List.of(initial, obsolete), List.of(), List.of(review));
        assertThat(
                        service.summarize(org, Set.of(initial.getTarget()), at)
                                .get(initial.getTarget())
                                .shipping())
                .isEqualTo(PaymentOperationalStatus.REVIEW_REQUIRED);
    }

    @Test
    void exactVerifiedPrincipalIsSettledButMismatchedAmountRequiresReview() {
        var request =
                request(
                        PaymentTarget.directOrder(id),
                        PaymentPurpose.DIRECT_ORDER_INITIAL,
                        AcceptanceStatus.CLOSED);
        var payment = mock(Payment.class);
        UUID paymentId = UUID.randomUUID();
        when(request.getSettledPaymentId()).thenReturn(paymentId);
        when(payment.getId()).thenReturn(paymentId);
        UUID requestId = request.getId();
        when(payment.getPaymentRequestId()).thenReturn(requestId);
        when(payment.getOrganizationId()).thenReturn(org);
        when(payment.getProviderTransactionId()).thenReturn("sandbox-proof");
        when(payment.getStatus()).thenReturn(PaymentStatus.SUCCEEDED);
        when(payment.getExpectedAmount()).thenReturn(new BigDecimal("1000"));
        when(payment.getConfirmedAmount()).thenReturn(new BigDecimal("1000"));
        when(payment.getCurrency()).thenReturn("XOF");
        when(payment.getConfirmedCurrency()).thenReturn("XOF");
        facts(List.of(request), List.of(payment), List.of());
        assertThat(
                        service.summarize(org, Set.of(request.getTarget()), at)
                                .get(request.getTarget())
                                .initial())
                .isEqualTo(PaymentOperationalStatus.SETTLED);
        when(payment.getConfirmedAmount()).thenReturn(new BigDecimal("999"));
        assertThat(
                        service.summarize(org, Set.of(request.getTarget()), at)
                                .get(request.getTarget())
                                .initial())
                .isEqualTo(PaymentOperationalStatus.REVIEW_REQUIRED);
    }

    @Test
    void foreignOrganizationsOtherTargetTypesAndSubscriptionsCannotLeakIntoSummary() {
        var foreign =
                request(
                        PaymentTarget.order(id),
                        PaymentPurpose.INITIAL_ORDER,
                        AcceptanceStatus.OPEN);
        when(foreign.getOrganizationId()).thenReturn(UUID.randomUUID());
        var otherType =
                request(
                        PaymentTarget.directOrder(id),
                        PaymentPurpose.DIRECT_ORDER_INITIAL,
                        AcceptanceStatus.OPEN);
        facts(List.of(foreign, otherType), List.of(), List.of());
        assertThat(service.summarize(org, Set.of(PaymentTarget.order(id)), at)).isEmpty();
        assertThatThrownBy(() -> service.summarize(org, Set.of(PaymentTarget.subscription(id)), at))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void authorizationPrecedesEvenEmptyReadsAndEmptyPagesDoNotQueryPayments() {
        assertThat(service.summarize(org, Set.of(), at)).isEmpty();
        verify(access).requirePermission(org, OrganizationPermission.VIEW_ORDERS);
        verifyNoInteractions(store);
        doThrow(new ApiException(403, "FORBIDDEN", "Interdit"))
                .when(access)
                .requirePermission(org, OrganizationPermission.VIEW_ORDERS);
        assertThatThrownBy(() -> service.summarize(org, Set.of(PaymentTarget.order(id)), at))
                .isInstanceOf(ApiException.class);
        verifyNoInteractions(store);
    }

    private PaymentRequest request(
            PaymentTarget target, PaymentPurpose purpose, AcceptanceStatus status) {
        var r = mock(PaymentRequest.class);
        when(r.getId()).thenReturn(UUID.randomUUID());
        when(r.getOrganizationId()).thenReturn(org);
        when(r.getTarget()).thenReturn(target);
        when(r.getPurpose()).thenReturn(purpose);
        when(r.getAcceptanceStatus()).thenReturn(status);
        when(r.getExpectedAmount()).thenReturn(new BigDecimal("1000"));
        when(r.getCurrency()).thenReturn("XOF");
        when(r.getExpiresAt()).thenReturn(at.plusSeconds(300));
        return r;
    }

    private void facts(
            List<PaymentRequest> requests, List<Payment> attempts, List<PaymentReview> reviews) {
        var requestIds = requests.stream().map(PaymentRequest::getId).toList();
        when(store.orderRequestIds(org, Set.of(id))).thenReturn(requestIds);
        when(store.facts(anyList()))
                .thenReturn(new PaymentDashboardStore.Facts(requests, attempts, reviews));
    }
}
