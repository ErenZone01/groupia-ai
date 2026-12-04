package sn.groupia.payment.api;

import java.time.Instant;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/** Minimal merchant order-list indicators. Never grants financial write or invoice access. */
public interface MerchantOrderPayments {
    Map<PaymentTarget, Indicator> summarize(
            UUID organizationId, Set<PaymentTarget> orders, Instant at);

    record Indicator(PaymentOperationalStatus initial, PaymentOperationalStatus shipping) {}
}
