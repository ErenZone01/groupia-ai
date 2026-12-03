package sn.groupia.directsales.infrastructure;

import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import sn.groupia.directsales.application.DirectCartQuoteService;
import sn.groupia.directsales.application.DirectDeliveryPolicyService;
import sn.groupia.directsales.application.DirectStorefrontService;

@RestController
class DirectStorefrontController {
    private final DirectStorefrontService direct;
    private final DirectCartQuoteService carts;
    private final DirectDeliveryPolicyService delivery;

    DirectStorefrontController(
            DirectStorefrontService direct,
            DirectCartQuoteService carts,
            DirectDeliveryPolicyService delivery) {
        this.direct = direct;
        this.carts = carts;
        this.delivery = delivery;
    }

    record NameInput(@NotBlank @Size(max = 160) String displayName) {}

    record OfferInput(
            @NotNull UUID variantId, @NotNull @Min(1) @Max(999999999999L) Long priceXof) {}

    record UpdateInput(
            @NotNull @Min(0) Long version,
            @NotNull @Min(1) @Max(999999999999L) Long priceXof,
            @NotNull Boolean published) {}

    @GetMapping("/api/organizations/{organizationId}/direct-store")
    DirectStorefrontService.Storefront manager(@PathVariable UUID organizationId) {
        return direct.manager(organizationId);
    }

    @PutMapping("/api/organizations/{organizationId}/direct-store")
    DirectStorefrontService.Storefront name(
            @PathVariable UUID organizationId, @Valid @RequestBody NameInput request) {
        return direct.setName(organizationId, request.displayName());
    }

    @PostMapping("/api/organizations/{organizationId}/direct-store/offers")
    DirectStorefrontService.Storefront add(
            @PathVariable UUID organizationId, @Valid @RequestBody OfferInput request) {
        return direct.add(organizationId, request.variantId(), request.priceXof());
    }

    record BatchInput(
            @NotNull @Size(min = 1, max = 100)
                    java.util.List<DirectStorefrontService.BatchOffer> offers,
            @NotNull Boolean published) {}

    @PostMapping("/api/organizations/{organizationId}/direct-store/offers/batch")
    @io.swagger.v3.oas.annotations.Operation(operationId = "createDirectOfferBatch")
    ResponseEntity<DirectStorefrontService.Storefront> batch(
            @PathVariable UUID organizationId,
            @RequestHeader("Idempotency-Key") UUID requestId,
            @Valid @RequestBody BatchInput request) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(
                        direct.addBatch(
                                organizationId, requestId, request.offers(), request.published()));
    }

    @PutMapping("/api/organizations/{organizationId}/direct-store/offers/{offerId}")
    DirectStorefrontService.Storefront update(
            @PathVariable UUID organizationId,
            @PathVariable UUID offerId,
            @Valid @RequestBody UpdateInput request) {
        return direct.update(
                organizationId,
                offerId,
                request.version(),
                request.priceXof(),
                request.published());
    }

    record StockInput(
            @NotNull @Min(0) Long stockVersion, @Min(0) @Max(1000000000L) Long available) {}

    record OfferVersion(@NotNull @Min(0) Long version) {}

    @PostMapping("/api/organizations/{organizationId}/direct-store/offers/{offerId}/archive")
    @io.swagger.v3.oas.annotations.Operation(operationId = "archiveDirectOffer")
    DirectStorefrontService.Storefront archive(
            @PathVariable UUID organizationId,
            @PathVariable UUID offerId,
            @Valid @RequestBody OfferVersion input) {
        return direct.archive(organizationId, offerId, input.version(), true);
    }

    @PostMapping("/api/organizations/{organizationId}/direct-store/offers/{offerId}/restore")
    @io.swagger.v3.oas.annotations.Operation(operationId = "restoreDirectOffer")
    DirectStorefrontService.Storefront restore(
            @PathVariable UUID organizationId,
            @PathVariable UUID offerId,
            @Valid @RequestBody OfferVersion input) {
        return direct.archive(organizationId, offerId, input.version(), false);
    }

    @PutMapping("/api/organizations/{organizationId}/direct-store/offers/{offerId}/stock")
    DirectStorefrontService.Storefront stock(
            @PathVariable UUID organizationId,
            @PathVariable UUID offerId,
            @Valid @RequestBody StockInput request) {
        return direct.stock(organizationId, offerId, request.stockVersion(), request.available());
    }

    @GetMapping("/api/organizations/{organizationId}/direct-store/delivery-policy")
    @io.swagger.v3.oas.annotations.Operation(operationId = "getDirectDeliveryPolicy")
    ResponseEntity<DirectDeliveryPolicyService.Policy> deliveryPolicy(
            @PathVariable UUID organizationId) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(delivery.manager(organizationId));
    }

    @PutMapping("/api/organizations/{organizationId}/direct-store/delivery-policy")
    @io.swagger.v3.oas.annotations.Operation(operationId = "updateDirectDeliveryPolicy")
    ResponseEntity<DirectDeliveryPolicyService.Policy> updateDeliveryPolicy(
            @PathVariable UUID organizationId,
            @RequestBody DirectDeliveryPolicyService.Policy request) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(delivery.save(organizationId, request));
    }

    @GetMapping("/api/public/direct-stores/{publicIdentifier}/delivery-policy")
    @io.swagger.v3.oas.annotations.Operation(operationId = "getPublicDirectDeliveryPolicy")
    ResponseEntity<DirectDeliveryPolicyService.Policy> publicDeliveryPolicy(
            @PathVariable UUID publicIdentifier) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(delivery.publicPolicy(publicIdentifier));
    }

    record QuoteInput(java.util.List<DirectCartQuoteService.RequestedLine> lines) {}

    @PostMapping("/api/public/direct-stores/{publicIdentifier}/quote")
    ResponseEntity<DirectCartQuoteService.Quote> quote(
            @PathVariable UUID publicIdentifier, @RequestBody QuoteInput request) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(carts.quote(publicIdentifier, request == null ? null : request.lines()));
    }

    @GetMapping("/api/public/direct-stores/{publicIdentifier}")
    ResponseEntity<DirectStorefrontService.Storefront> publicStore(
            @PathVariable UUID publicIdentifier) {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.noStore())
                .body(direct.publicStore(publicIdentifier));
    }
}
