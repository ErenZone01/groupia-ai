package sn.groupia.payment.infrastructure.web;

import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import sn.groupia.payment.api.PaymentTargetType;
import sn.groupia.payment.api.dto.PublicCheckoutPolicyView;
import sn.groupia.payment.application.service.PublicCheckoutPolicy;

@RestController
class PublicCheckoutPolicyController {
    private final PublicCheckoutPolicy policy;

    PublicCheckoutPolicyController(PublicCheckoutPolicy policy) {
        this.policy = policy;
    }

    @GetMapping("/api/public/checkout/payment-policy")
    @io.swagger.v3.oas.annotations.Operation(operationId = "publicCheckoutPaymentPolicy")
    ResponseEntity<PublicCheckoutPolicyView> read(@RequestParam PaymentTargetType type) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(policy.read(type));
    }
}
