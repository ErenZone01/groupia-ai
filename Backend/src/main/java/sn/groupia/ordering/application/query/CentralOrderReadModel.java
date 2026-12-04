package sn.groupia.ordering.application.query;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface CentralOrderReadModel {
    Result search(
            UUID organizationId,
            String type,
            String query,
            String status,
            String fulfillment,
            UUID campaignId,
            Instant from,
            Instant to,
            Instant asOf,
            int page,
            int size);

    record Row(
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
            BigDecimal goodsSubtotal,
            BigDecimal amount,
            String amountScope,
            String currency,
            Instant placedAt,
            int itemCount,
            List<UUID> previewProductIds) {}

    record Result(List<Row> items, long totalElements, long groupingCount, long directCount) {}
}
