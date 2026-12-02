package sn.groupia.payment.infrastructure.provider.saspay;

import java.time.Clock;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.*;
import org.springframework.core.env.Environment;
import org.springframework.core.env.Profiles;
import org.springframework.scheduling.annotation.EnableScheduling;
import sn.groupia.payment.domain.repository.PaymentQuoteStore;
import tools.jackson.databind.ObjectMapper;

@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(SaspayProperties.class)
class SaspayConfiguration {
    @Bean
    @ConditionalOnProperty(name = "groupia.payment.saspay.enabled", havingValue = "true")
    SaspayPaymentProvider saspayPaymentProvider(
            SaspayProperties p,
            PaymentQuoteStore quotes,
            ObjectMapper json,
            Clock clock,
            Environment environment,
            sn.groupia.payment.application.service.SaspayTechnicalEmailPolicy contactPolicy,
            @org.springframework.beans.factory.annotation.Value(
                            "${groupia.payment.saspay.allow-fractional-xof-fees:false}")
                    boolean allowFractionalXofFees,
            @org.springframework.beans.factory.annotation.Value(
                            "${groupia.customer-access.public-base-url:http://localhost:4200}")
                    String publicBaseUrl) {
        validateProfile(p, environment);
        return new SaspayPaymentProvider(
                new SaspayClient(SaspayClient.builder(p).build(), json, clock),
                p,
                quotes,
                json,
                clock,
                allowFractionalXofFees,
                java.net.URI.create(publicBaseUrl),
                false,
                contactPolicy);
    }

    @Configuration(proxyBeanMethods = false)
    @ConditionalOnProperty(
            name = {
                "groupia.payment.saspay.enabled",
                "groupia.payment.saspay.history-audit.enabled"
            },
            havingValue = "true")
    @EnableScheduling
    static class HistoryAuditScheduling {}

    static void validateProfile(SaspayProperties p, Environment environment) {
        boolean prod = environment.acceptsProfiles(Profiles.of("prod"));
        if (p.isLive() && !prod)
            throw new IllegalArgumentException("SasPay live pilot requires Spring prod profile");
        if (!p.isLive() && prod)
            throw new IllegalArgumentException(
                    "SasPay prod profile requires an explicitly enabled live pilot");
    }
}
