package sn.groupia.payment.application.service;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

import org.junit.jupiter.api.Test;
import sn.groupia.payment.api.*;
import sn.groupia.shared.api.ApiException;

class PublicCheckoutPolicyTests {
    @Test
    void fallbackCapabilityDoesNotEnablePaymentsOrApplyToSubscriptionInvoices() {
        var payments = mock(PaymentOperations.class);
        var policy = new PublicCheckoutPolicy(payments, target -> true, true, true, true);
        assertThat(policy.read(PaymentTargetType.ORDER).available()).isFalse();
        assertThat(policy.read(PaymentTargetType.ORDER).customerEmailRequired()).isFalse();
        assertThatThrownBy(() -> policy.read(PaymentTargetType.SUBSCRIPTION_INVOICE))
                .isInstanceOf(ApiException.class);
        verify(payments, times(2)).providerAvailable("SASPAY");
        verifyNoMoreInteractions(payments);
    }

    @Test
    void directRequiresEveryExistingRolloutGateAndProviderAvailability() {
        var payments = mock(PaymentOperations.class);
        when(payments.providerAvailable("SASPAY")).thenReturn(true);
        for (int flags = 0; flags < 8; flags++) {
            var policy =
                    new PublicCheckoutPolicy(
                            payments,
                            target -> false,
                            (flags & 1) != 0,
                            (flags & 2) != 0,
                            (flags & 4) != 0);
            assertThat(policy.read(PaymentTargetType.DIRECT_ORDER).available())
                    .isEqualTo(flags == 7);
            assertThat(policy.read(PaymentTargetType.DIRECT_ORDER).customerEmailRequired())
                    .isTrue();
            assertThat(policy.read(PaymentTargetType.ORDER).available()).isTrue();
        }
    }
}
