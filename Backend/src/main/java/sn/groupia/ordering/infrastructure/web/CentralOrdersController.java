package sn.groupia.ordering.infrastructure.web;

import java.time.LocalDate;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import sn.groupia.ordering.api.dto.CentralOrderPage;
import sn.groupia.ordering.application.service.CentralOrdersService;

@RestController
class CentralOrdersController {
    private final CentralOrdersService orders;

    CentralOrdersController(CentralOrdersService orders) {
        this.orders = orders;
    }

    @GetMapping("/api/organizations/{organizationId}/commerce/orders")
    @io.swagger.v3.oas.annotations.Operation(operationId = "centralOrders")
    ResponseEntity<CentralOrderPage> list(
            @PathVariable UUID organizationId,
            @RequestParam(required = false) String type,
            @RequestParam(required = false) String query,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String fulfillment,
            @RequestParam(required = false) UUID campaignId,
            @RequestParam(required = false) LocalDate from,
            @RequestParam(required = false) LocalDate to,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(
                        orders.list(
                                organizationId,
                                type,
                                query,
                                status,
                                fulfillment,
                                campaignId,
                                from,
                                to,
                                page,
                                size));
    }
}
