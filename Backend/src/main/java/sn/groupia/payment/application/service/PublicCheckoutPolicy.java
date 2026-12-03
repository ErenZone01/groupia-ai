package sn.groupia.payment.application.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import sn.groupia.payment.api.*;
import sn.groupia.payment.api.dto.PublicCheckoutPolicyView;
import sn.groupia.shared.api.ApiException;

@Service
public class PublicCheckoutPolicy {
    private final PaymentOperations payments;
    private final PaymentContactPolicy contact;
    private final boolean directEnabled;

    public PublicCheckoutPolicy(
            PaymentOperations payments,
            PaymentContactPolicy contact,
            @Value("${groupia.direct-sales.checkout.enabled:false}") boolean checkout,
            @Value("${groupia.direct-sales.payment-obligation.auto-prepare.enabled:false}")
                    boolean prepare,
            @Value("${groupia.direct-sales.payment-initiation.enabled:false}") boolean initiate) {
        this.payments = payments;
        this.contact = contact;
        this.directEnabled = checkout && prepare && initiate;
    }

    public PublicCheckoutPolicyView read(PaymentTargetType type) {
        if (type != PaymentTargetType.ORDER && type != PaymentTargetType.DIRECT_ORDER)
            throw new ApiException(400, "INVALID_CHECKOUT_TYPE", "Type de commande invalide.");
        return new PublicCheckoutPolicyView(
                "SASPAY",
                (type == PaymentTargetType.ORDER || directEnabled)
                        && payments.providerAvailable("SASPAY"),
                !contact.permitsMissingCustomerEmail(type));
    }
}
