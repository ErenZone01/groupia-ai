package sn.groupia;

import static org.assertj.core.api.Assertions.*;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import jakarta.persistence.EntityManager;
import java.time.Clock;
import java.time.LocalDate;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.env.MockEnvironment;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import sn.groupia.platform.application.PlatformAdminAccess;

@SpringBootTest(properties = "groupia.platform.admin.enabled=true")
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
class PlatformAdminHttpIntegrationTests {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired EntityManager entities;

    @Test
    void anonymousMerchantRevokedAndDisabledUsersCannotReadGlobalData() throws Exception {
        var f = MerchantSettlementFixtures.seed(jdbc);
        String[] endpoints = {
            "/overview",
            "/organizations",
            "/subscriptions",
            "/subscriptions/analytics",
            "/organizations/" + f.org()
        };
        for (var endpoint : endpoints) {
            mvc.perform(get(path(endpoint))).andExpect(status().isUnauthorized());
            mvc.perform(get(path(endpoint)).with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                    .andExpect(status().isForbidden());
        }
        mvc.perform(get(path("/access")).with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.allowed").value(false));
        grant(f.actor());
        mvc.perform(get(path("/overview")).with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                .andExpect(status().isOk())
                .andExpect(header().string("Cache-Control", "no-store"));
        jdbc.update("UPDATE platform_admin_grants SET revoked_at=now() WHERE user_id=?", f.actor());
        mvc.perform(get(path("/overview")).with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                .andExpect(status().isForbidden());
        jdbc.update("UPDATE platform_admin_grants SET revoked_at=null WHERE user_id=?", f.actor());
        jdbc.update("UPDATE user_accounts SET status='DISABLED' WHERE id=?", f.actor());
        entities.clear();
        mvc.perform(get(path("/overview")).with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                .andExpect(status().isUnauthorized());
        assertThat(
                        jdbc.queryForObject(
                                "SELECT count(*) FROM platform_admin_read_audit WHERE actor_id=? AND outcome='DENIED'",
                                Long.class,
                                f.actor()))
                .isEqualTo(6);
    }

    @Test
    void allOrganizationsIncludeEmptyShopsAndFuturePeriodsDoNotActivateExpiredSubscription()
            throws Exception {
        var f = MerchantSettlementFixtures.seed(jdbc);
        grant(f.actor());
        var empty = UUID.randomUUID();
        jdbc.update(
                "INSERT INTO organizations(id,name,status,created_at,updated_at) VALUES (?,'Sans vente','ACTIVE',now(),now())",
                empty);
        var sub = subscription(empty);
        legacyPeriod(empty, sub, 5, 35);
        mvc.perform(
                        get(path("/organizations"))
                                .param("query", "Sans vente")
                                .with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1))
                .andExpect(jsonPath("$.items[0].subscriptionStatus").value("PAST_DUE"))
                .andExpect(jsonPath("$.items[0].futurePaidPeriods").value(1))
                .andExpect(jsonPath("$.items[0].currentPeriodEnd").isEmpty());
        mvc.perform(
                        get(path("/organizations/" + empty))
                                .with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalPeriods").value(1))
                .andExpect(jsonPath("$.verifiedGrossRevenueXof").value(0));
        mvc.perform(get(path("/overview")).with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.organizations").value(2))
                .andExpect(jsonPath("$.expired").value(1))
                .andExpect(jsonPath("$.notProvisioned").value(1))
                .andExpect(jsonPath("$.paidActive").value(0));
        legacyPeriod(empty, sub, -1, 4);
        mvc.perform(
                        get(path("/subscriptions"))
                                .param("status", "ACTIVE")
                                .with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1));
        jdbc.update("UPDATE organization_subscriptions SET status='SUSPENDED' WHERE id=?", sub);
        mvc.perform(
                        get(path("/subscriptions"))
                                .param("status", "SUSPENDED")
                                .with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(1));
    }

    @Test
    void revenueCountsVerifiedSubscriptionPrincipalOnceAndNeverOrderFundsOrLegacyPeriods()
            throws Exception {
        var f = MerchantSettlementFixtures.seed(jdbc);
        grant(f.actor());
        MerchantSettlementFixtures.settled(jdbc, f, "INITIAL_ORDER");
        var sub = subscription(f.org());
        legacyPeriod(f.org(), sub, -50, -20);
        verifiedSubscription(f.org(), sub);
        for (int i = 0; i < 2; i++) {
            mvc.perform(
                            get(path("/overview"))
                                    .with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.verifiedGrossRevenueXof").value(12345))
                    .andExpect(jsonPath("$.cumulativeGrossRevenueXof").value(12345))
                    .andExpect(jsonPath("$.verifiedPayments").value(1))
                    .andExpect(jsonPath("$.mrrXof").isEmpty())
                    .andExpect(jsonPath("$.netRevenueXof").isEmpty())
                    .andExpect(jsonPath("$.maturedTrialCohort").value(1))
                    .andExpect(jsonPath("$.convertedTrialCohort").value(1));
        }
        mvc.perform(
                        get(path("/subscriptions/analytics"))
                                .param("from", LocalDate.now().withDayOfMonth(1).toString())
                                .with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                .andExpect(result -> assertThat(result.getResolvedException()).isNull())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.currency").value("XOF"))
                .andExpect(jsonPath("$.months[0].verifiedGrossRevenueXof").value(12345))
                .andExpect(jsonPath("$.months[0].verifiedPayments").value(1));
        assertThat(jdbc.queryForObject("SELECT count(*) FROM payments", Long.class)).isEqualTo(2);
    }

    @Test
    void filtersAreBoundedAndRateLimitIsPersistedWithoutExposingContacts() throws Exception {
        var f = MerchantSettlementFixtures.seed(jdbc);
        grant(f.actor());
        for (var query :
                new String[] {
                    "?size=51", "?page=-1", "?status=OWNER", "?subscriptionStatus=invalid"
                }) {
            mvc.perform(
                            get(path("/organizations" + query))
                                    .with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                    .andExpect(status().isBadRequest());
        }
        mvc.perform(
                        get(path("/overview"))
                                .param("from", "2026-10-01")
                                .param("to", "2026-09-01")
                                .with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                .andExpect(status().isBadRequest());
        mvc.perform(
                        get(path("/subscriptions/analytics"))
                                .param("interval", "DAY")
                                .with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                .andExpect(status().isBadRequest());
        String body =
                mvc.perform(
                                get(path("/organizations"))
                                        .with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                        .andExpect(status().isOk())
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        assertThat(body).doesNotContain("phone", "billingEmail", "password", "trackingToken");
        jdbc.update(
                "UPDATE platform_admin_read_limits SET attempts=120,window_start=date_trunc('minute',now()) WHERE actor_id=?",
                f.actor());
        mvc.perform(get(path("/overview")).with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                .andExpect(status().isTooManyRequests());
        assertThat(
                        jdbc.queryForObject(
                                "SELECT count(*) FROM platform_admin_read_audit WHERE outcome='RATE_LIMITED'",
                                Long.class))
                .isEqualTo(1);
        assertThatThrownBy(() -> jdbc.update("DELETE FROM platform_admin_read_audit"))
                .isInstanceOf(org.springframework.dao.DataIntegrityViolationException.class);
    }

    @Test
    void productionCannotBeOpenedByFeatureFlagOrMerchantGrantWithoutMfa() {
        var f = MerchantSettlementFixtures.seed(jdbc);
        grant(f.actor());
        var guard =
                new PlatformAdminAccess(
                        jdbc,
                        () -> f.actor(),
                        Clock.systemUTC(),
                        new MockEnvironment().withProperty("spring.profiles.active", "prod"),
                        true,
                        true);
        assertThat(guard.access().allowed()).isFalse();
        assertThat(guard.access().mfaRequired()).isTrue();
    }

    private void grant(UUID user) {
        jdbc.update(
                "INSERT INTO platform_admin_grants(user_id,permission,granted_at) VALUES (?,'PLATFORM_READ',now())",
                user);
    }

    private UUID subscription(UUID org) {
        UUID id = UUID.randomUUID();
        jdbc.update(
                """
                INSERT INTO organization_subscriptions(id,organization_id,status,trial_started_at,trial_ends_at,
                  trial_provenance,created_at,updated_at)
                VALUES (?,?,'TRIALING',now()-interval '60 days',now()-interval '30 days','ORGANIZATION_CREATED',now()-interval '60 days',now())
                """,
                id,
                org);
        return id;
    }

    private void legacyPeriod(UUID org, UUID sub, int start, int end) {
        UUID id = UUID.randomUUID();
        jdbc.update(
                """
                INSERT INTO subscription_periods(id,organization_id,subscription_id,plan_code,amount,currency,billing_interval,
                  period_start,period_end,provider,provider_transaction_id,provider_reference,status,paid_at,created_at)
                VALUES (?,?,?,'STANDARD_MONTHLY',999,'XOF','MONTHLY',now()+make_interval(days=>?),now()+make_interval(days=>?),
                  'SIMULATED',?,?,'PAID',now(),now())
                """,
                id,
                org,
                sub,
                start,
                end,
                id.toString(),
                id.toString());
    }

    private void verifiedSubscription(UUID org, UUID sub) {
        UUID invoice = UUID.randomUUID(), request = UUID.randomUUID(), payment = UUID.randomUUID();
        jdbc.update(
                """
                INSERT INTO payment_requests(id,organization_id,purpose,business_reference,expected_amount,goods_amount,fee_amount,
                  shipping_amount,currency,acceptance_status,expires_at,created_at,target_type,target_id)
                VALUES (?,?,'SUBSCRIPTION_MONTHLY',?,12345,0,0,0,'XOF','OPEN',now()+interval '30 days',now()-interval '1 minute','SUBSCRIPTION_INVOICE',?)
                """,
                request,
                org,
                "SUB:" + invoice,
                invoice);
        jdbc.update(
                """
                INSERT INTO subscription_invoices(id,organization_id,subscription_id,billing_period_key,reference,plan_code,period_start,period_end,
                  billing_timezone,amount,currency,billing_interval,billing_name,billing_phone_e164,billing_country,billing_locale,payment_request_id,
                  status,creation_key,created_at)
                VALUES (?,?,?,?,?,'STANDARD_MONTHLY',now(),now()+interval '30 days','Africa/Dakar',12345,'XOF','MONTHLY',
                  'Synthetic invoice','+221771234567','SN','fr-FR',?,'OPEN',?,now()-interval '1 minute')
                """,
                invoice,
                org,
                sub,
                invoice.toString(),
                invoice.toString(),
                request,
                invoice.toString());
        jdbc.update(
                """
                INSERT INTO payments(id,organization_id,payment_request_id,provider,provider_account_reference,merchant_reference,provider_transaction_id,
                  provider_idempotency_key,initiation_key,expected_amount,currency,confirmed_amount,confirmed_currency,status,reconciliation_required,
                  initiated_at,confirmed_at,payment_reference)
                VALUES (?,?,?,'SIMULATED','test-account',?,?,?,?,12345,'XOF',12345,'XOF','SUCCEEDED',false,now()-interval '1 minute',now(),?)
                """,
                payment,
                org,
                request,
                "GP-" + payment,
                payment.toString(),
                payment.toString(),
                payment.toString(),
                payment.toString());
        jdbc.update(
                "UPDATE payment_requests SET acceptance_status='CLOSED',settled_payment_id=?,closed_at=now() WHERE id=?",
                payment,
                request);
        jdbc.update(
                "UPDATE subscription_invoices SET status='PAID',settled_payment_id=?,paid_at=now() WHERE id=?",
                payment,
                invoice);
        jdbc.update(
                """
                INSERT INTO subscription_periods(id,organization_id,subscription_id,plan_code,amount,currency,billing_interval,
                  period_start,period_end,provider,provider_transaction_id,provider_reference,status,paid_at,created_at,
                  subscription_invoice_id,payment_request_id,payment_id,provider_account_reference)
                VALUES (?,?,?,'STANDARD_MONTHLY',12345,'XOF','MONTHLY',now(),now()+interval '30 days','SIMULATED',?,?,'PAID',now(),now(),?,?,?,'test-account')
                """,
                UUID.randomUUID(),
                org,
                sub,
                payment.toString(),
                payment.toString(),
                invoice,
                request,
                payment);
    }

    private String path(String suffix) {
        return "/api/platform/admin" + suffix;
    }
}
