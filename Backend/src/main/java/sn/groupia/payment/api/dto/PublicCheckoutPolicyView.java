package sn.groupia.payment.api.dto;

/** Public presentation capability only; never an authorization to initiate or settle a payment. */
public record PublicCheckoutPolicyView(
        String provider, boolean available, boolean customerEmailRequired) {}
