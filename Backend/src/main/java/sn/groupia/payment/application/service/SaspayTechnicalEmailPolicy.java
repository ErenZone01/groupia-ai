package sn.groupia.payment.application.service;

import java.util.Locale;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import sn.groupia.payment.api.PaymentContactPolicy;
import sn.groupia.payment.api.PaymentTargetType;

/** Explicit operator opt-in; the address is used only to compose the outbound hosted payload. */
@Component
public final class SaspayTechnicalEmailPolicy implements PaymentContactPolicy {
    private final boolean enabled;
    private final String address;

    public SaspayTechnicalEmailPolicy(
            @Value("${groupia.payment.saspay.technical-email.enabled:false}") boolean enabled,
            @Value("${groupia.payment.saspay.technical-email.address:}") String address,
            @Value("${groupia.payment.saspay.technical-email.provider-approval-reference:}")
                    String approval) {
        this.enabled = enabled;
        this.address = address == null ? "" : address.strip();
        if (enabled
                && (!valid(this.address)
                        || approval == null
                        || approval.strip().length() < 8
                        || approval.length() > 200
                        || approval.chars().anyMatch(Character::isISOControl)))
            throw new IllegalArgumentException(
                    "Technical payer email requires a real configured address and a recorded provider approval reference");
    }

    public static SaspayTechnicalEmailPolicy disabled() {
        return new SaspayTechnicalEmailPolicy(false, "", "");
    }

    @Override
    public boolean permitsMissingCustomerEmail(PaymentTargetType target) {
        return enabled
                && (target == PaymentTargetType.ORDER || target == PaymentTargetType.DIRECT_ORDER);
    }

    public String outboundEmail(String customerEmail, PaymentTargetType target) {
        // An invalid supplied address is never silently replaced. Existing validation will reject
        // it.
        if (customerEmail != null && !customerEmail.isBlank()) return customerEmail;
        return permitsMissingCustomerEmail(target) ? address : customerEmail;
    }

    private static boolean valid(String address) {
        if (address.length() > 254 || !address.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+"))
            return false;
        String domain = address.substring(address.lastIndexOf('@') + 1).toLowerCase(Locale.ROOT);
        return !(domain.equals("example.com")
                || domain.equals("example.net")
                || domain.equals("example.org")
                || domain.endsWith(".example")
                || domain.endsWith(".invalid")
                || domain.endsWith(".test")
                || domain.endsWith(".localhost")
                || domain.endsWith(".local"));
    }

    @Override
    public String toString() {
        return "SaspayTechnicalEmailPolicy[redacted]";
    }
}
