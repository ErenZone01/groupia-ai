package sn.groupia.ordering.api.dto;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;
import sn.groupia.payment.api.PaymentOperationalStatus;

public record CentralOrderPage(
        List<Item> items,
        int page,
        int size,
        long totalElements,
        long totalPages,
        long groupingCount,
        long directCount,
        Instant asOf) {
    @io.swagger.v3.oas.annotations.media.Schema(name = "CentralOrderItem")
    public record Item(
            String type,
            UUID id,
            String orderNumber,
            UUID campaignId,
            String campaignTitle,
            String customerName,
            String customerPhone,
            String commercialStatus,
            String fulfillmentStatus,
            String fulfillmentMethod,
            PaymentOperationalStatus initialPaymentStatus,
            PaymentOperationalStatus shippingPaymentStatus,
            BigDecimal goodsSubtotal,
            BigDecimal amount,
            String amountScope,
            String currency,
            Instant placedAt,
            int itemCount,
            List<UUID> previewProductIds) {}
}
