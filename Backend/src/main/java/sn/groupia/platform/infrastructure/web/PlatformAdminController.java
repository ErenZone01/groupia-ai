package sn.groupia.platform.infrastructure.web;

import io.swagger.v3.oas.annotations.Operation;
import java.time.LocalDate;
import java.util.UUID;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import sn.groupia.platform.api.PlatformViews.*;
import sn.groupia.platform.application.PlatformAdminAccess;
import sn.groupia.platform.application.PlatformAdminService;

@RestController
@RequestMapping("/api/platform/admin")
public class PlatformAdminController {
    private final PlatformAdminAccess access;
    private final PlatformAdminService service;

    public PlatformAdminController(PlatformAdminAccess access, PlatformAdminService service) {
        this.access = access;
        this.service = service;
    }

    private static <T> ResponseEntity<T> response(T body) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(body);
    }

    @GetMapping("/access")
    @Operation(operationId = "platformAdminAccess")
    public ResponseEntity<Access> access() {
        return response(access.access());
    }

    @GetMapping("/overview")
    @Operation(operationId = "platformOverview")
    public ResponseEntity<Overview> overview(
            @RequestParam(required = false) LocalDate from,
            @RequestParam(required = false) LocalDate to) {
        return response(service.overview(from, to));
    }

    @GetMapping("/organizations")
    @Operation(operationId = "platformOrganizations")
    public ResponseEntity<OrganizationPage> organizations(
            @RequestParam(required = false) String query,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String subscriptionStatus,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return response(service.organizations(query, status, subscriptionStatus, null, page, size));
    }

    @GetMapping("/organizations/{id}")
    @Operation(operationId = "platformOrganizationDetail")
    public ResponseEntity<OrganizationDetail> organization(@PathVariable UUID id) {
        return response(service.organization(id));
    }

    @GetMapping("/subscriptions")
    @Operation(operationId = "platformSubscriptions")
    public ResponseEntity<OrganizationPage> subscriptions(
            @RequestParam(required = false) String query,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) LocalDate dueBefore,
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int size) {
        return response(service.organizations(query, null, status, dueBefore, page, size));
    }

    @GetMapping("/subscriptions/analytics")
    @Operation(operationId = "platformSubscriptionAnalytics")
    public ResponseEntity<Analytics> analytics(
            @RequestParam(required = false) LocalDate from,
            @RequestParam(required = false) LocalDate to,
            @RequestParam(defaultValue = "MONTH") String interval) {
        return response(service.analytics(from, to, interval));
    }
}
