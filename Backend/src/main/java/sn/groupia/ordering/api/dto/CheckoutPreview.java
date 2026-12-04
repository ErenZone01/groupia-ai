package sn.groupia.ordering.api.dto;

import java.math.BigDecimal;
import java.time.Instant;

/** Advisory amounts only. Checkout always revalidates the commercial terms. */
public record CheckoutPreview(
        String currency,
        BigDecimal goodsSubtotal,
        BigDecimal platformFeeAmount,
        BigDecimal estimatedShippingAmount,
        BigDecimal initialShippingChargeAmount,
        BigDecimal initialAmountDue,
        boolean shippingLater,
        Instant asOf) {}
