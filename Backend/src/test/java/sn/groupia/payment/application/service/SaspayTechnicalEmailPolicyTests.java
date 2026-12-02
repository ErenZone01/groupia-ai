package sn.groupia.payment.application.service;

import static org.assertj.core.api.Assertions.*;

import org.junit.jupiter.api.Test;
import sn.groupia.payment.api.PaymentTargetType;

class SaspayTechnicalEmailPolicyTests {
    @Test
    void disabledByDefaultAndNeverAppliesToSubscriptionBilling() {
        var disabled = SaspayTechnicalEmailPolicy.disabled();
        for (var target : PaymentTargetType.values())
            assertThat(disabled.outboundEmail(null, target)).isNull();
        var enabled =
                new SaspayTechnicalEmailPolicy(
                        true, "synthetic@groupia-fixture.sn", "SYNTHETIC-APPROVAL-ONLY");
        assertThat(enabled.outboundEmail(null, PaymentTargetType.SUBSCRIPTION_INVOICE)).isNull();
        assertThat(enabled.outboundEmail(null, null)).isNull();
        assertThat(enabled.outboundEmail(null, PaymentTargetType.ORDER))
                .isEqualTo("synthetic@groupia-fixture.sn");
        assertThat(enabled.outboundEmail(null, PaymentTargetType.DIRECT_ORDER))
                .isEqualTo("synthetic@groupia-fixture.sn");
        assertThat(enabled.outboundEmail("customer@example.com", PaymentTargetType.ORDER))
                .isEqualTo("customer@example.com");
        assertThat(enabled.outboundEmail("invalid", PaymentTargetType.ORDER)).isEqualTo("invalid");
        assertThat(enabled.toString()).doesNotContain("@", "SYNTHETIC");
    }

    @Test
    void optInFailsClosedWithoutApprovalOrWithReservedAddresses() {
        for (var address :
                new String[] {
                    "",
                    "invalid",
                    "a@groupia.example",
                    "a@example.com",
                    "a@example.org",
                    "a@localhost.test"
                })
            assertThatThrownBy(
                            () ->
                                    new SaspayTechnicalEmailPolicy(
                                            true, address, "SYNTHETIC-APPROVAL"))
                    .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(
                        () ->
                                new SaspayTechnicalEmailPolicy(
                                        true, "synthetic@groupia-fixture.sn", ""))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
