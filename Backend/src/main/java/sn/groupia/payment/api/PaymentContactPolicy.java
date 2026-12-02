package sn.groupia.payment.api;

/** Capability only. Never expose the provider's technical address as customer contact data. */
public interface PaymentContactPolicy {
    boolean permitsMissingCustomerEmail(PaymentTargetType target);
}
