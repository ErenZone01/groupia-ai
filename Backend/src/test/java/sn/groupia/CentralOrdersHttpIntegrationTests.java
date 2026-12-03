package sn.groupia;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.jwt;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import jakarta.persistence.EntityManager;
import java.util.*;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@Transactional
class CentralOrdersHttpIntegrationTests {
    @Autowired MockMvc mvc;
    @Autowired JdbcTemplate jdbc;
    @Autowired EntityManager entities;
    @Autowired JsonMapper json;

    @Test
    void globalPaginationSearchAndCompositeIdentityUseRealOwnerPublishedViews() throws Exception {
        var f = seed("OWNER");
        for (int i = 1; i <= 22; i++) direct(f, i == 1 ? f.order() : UUID.randomUUID(), i);
        var first =
                mvc.perform(
                                get(path(f.org()))
                                        .with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                        .andExpect(status().isOk())
                        .andExpect(header().string("Cache-Control", "no-store"))
                        .andExpect(jsonPath("$.totalElements").value(23))
                        .andExpect(jsonPath("$.totalPages").value(2))
                        .andExpect(jsonPath("$.groupingCount").value(1))
                        .andExpect(jsonPath("$.directCount").value(22))
                        .andExpect(jsonPath("$.items.length()").value(20))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        var second =
                mvc.perform(
                                get(path(f.org()))
                                        .param("page", "1")
                                        .with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                        .andExpect(status().isOk())
                        .andExpect(jsonPath("$.items.length()").value(3))
                        .andReturn()
                        .getResponse()
                        .getContentAsString();
        var identities = new HashSet<String>();
        for (var body : List.of(first, second))
            for (var item : json.readTree(body).path("items")) {
                assertThat(
                                identities.add(
                                        item.path("type").asText()
                                                + ":"
                                                + item.path("id").asText()))
                        .isTrue();
                assertThat(
                                item.path("initialPaymentStatus").isNull()
                                        || item.path("initialPaymentStatus").isMissingNode())
                        .isTrue();
            }
        assertThat(identities).contains("GROUPING:" + f.order(), "DIRECT:" + f.order());
        assertThat(first + second)
                .doesNotContain("tracking_token", "recovery_token", "checkout_request_fingerprint");
        mvc.perform(
                        get(path(f.org()))
                                .param("query", "Rare 100%")
                                .with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].orderNumber").value("DIR-000000000022"))
                .andExpect(jsonPath("$.items[0].amount").value(1300))
                .andExpect(jsonPath("$.items[0].amountScope").value("TOTAL"));
        mvc.perform(
                        get(path(f.org()))
                                .param("type", "GROUPING")
                                .param("query", "Migration")
                                .with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.items[0].amountScope").value("INITIAL"));
        mvc.perform(
                        get(path(f.org()))
                                .param("query", "_no_wildcard_")
                                .with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
        mvc.perform(
                        get(path(f.org()))
                                .param("type", "DIRECT")
                                .param("size", "5")
                                .with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(22))
                .andExpect(jsonPath("$.groupingCount").value(1))
                .andExpect(jsonPath("$.totalPages").value(5));
    }

    @ParameterizedTest
    @ValueSource(strings = {"OWNER", "MANAGER", "OPERATOR", "VIEWER"})
    void permissionsAreCheckedOnEveryReadAndNeverLeakAnotherOrganization(String role)
            throws Exception {
        var f = seed(role);
        mvc.perform(get(path(f.org()))).andExpect(status().isUnauthorized());
        mvc.perform(get(path(f.org())).with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                .andExpect(status().isOk());
        mvc.perform(
                        get(path(UUID.randomUUID()))
                                .with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                .andExpect(status().isForbidden());
        jdbc.update(
                "update organization_members set status='REVOKED',revoked_at=now() where user_account_id=?",
                f.actor());
        entities.clear();
        mvc.perform(get(path(f.org())).with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                .andExpect(status().isForbidden());
        jdbc.update("update user_accounts set status='DISABLED' where id=?", f.actor());
        entities.clear();
        mvc.perform(get(path(f.org())).with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void invalidFiltersAndUnboundedPagesAreRejected() throws Exception {
        var f = seed("OWNER");
        for (var p :
                Map.of(
                                "type",
                                "SUBSCRIPTION",
                                "size",
                                "51",
                                "page",
                                "10001",
                                "query",
                                "a".repeat(161),
                                "status",
                                "PAID",
                                "fulfillment",
                                "INVALID",
                                "to",
                                "2999-01-01")
                        .entrySet())
            mvc.perform(
                            get(path(f.org()))
                                    .param(p.getKey(), p.getValue())
                                    .with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                    .andExpect(status().isBadRequest());
        mvc.perform(
                        get(path(f.org()))
                                .param("from", "2025-02-02")
                                .param("to", "2025-02-01")
                                .with(jwt().jwt(j -> j.subject(f.actor().toString()))))
                .andExpect(status().isBadRequest());
    }

    private Fixture seed(String role) {
        UUID order = new DistributionMigrationTests().seedOrder(jdbc);
        UUID org =
                jdbc.queryForObject(
                        "select organization_id from orders where id=?", UUID.class, order);
        UUID actor = UUID.randomUUID(), store = UUID.randomUUID();
        jdbc.update(
                "insert into user_accounts(id,phone_number,password_hash,status,created_at,updated_at) values (?,'+221770000009','$2a$10$' || repeat('A',53),'ACTIVE',now(),now())",
                actor);
        jdbc.update(
                "insert into organization_members(id,organization_id,user_account_id,role,status,joined_at) values (?,?,?,?,'ACTIVE',now())",
                UUID.randomUUID(),
                org,
                actor,
                role);
        jdbc.update(
                "insert into direct_storefronts(id,organization_id,public_identifier,display_name,created_at,updated_at) values (?,?,?,'Central fixture',now(),now())",
                store,
                org,
                UUID.randomUUID());
        return new Fixture(org, actor, order, store);
    }

    private void direct(Fixture f, UUID id, int n) {
        jdbc.update(
                """
            insert into direct_orders(id,organization_id,storefront_id,order_number,status,fulfillment_method,currency,
                customer_contact_snapshot,goods_subtotal_xof,platform_fee_xof,platform_fee_rule_snapshot,
                amount_before_shipping_xof,shipping_quoted,shipping_fee_xof,accepted_total_xof,
                checkout_idempotency_key,checkout_request_fingerprint,placed_at)
            values (?,?,?,?,'PENDING_PAYMENT_INTEGRATION','PICKUP','XOF',
                '{"firstName":"Awa","lastName":"Fixture","phoneE164":"+221771234567"}',1000,300,'{}',
                1300,true,0,1300,?,repeat('a',64),now()-interval '1 minute')
            """,
                id,
                f.org(),
                f.store(),
                String.format(Locale.ROOT, "DIR-%012d", n),
                "central-checkout-" + n);
        jdbc.update(
                """
            insert into direct_order_items(id,organization_id,order_id,offer_id_snapshot,product_id_snapshot,
                product_variant_id_snapshot,product_name_snapshot,variant_attributes_snapshot,line_number,quantity,
                unit_price_xof,line_total_xof,price_revision_snapshot)
            values (?,?,?,?,?,?,?,'{}',1,1,1000,1000,0)
            """,
                UUID.randomUUID(),
                f.org(),
                id,
                UUID.randomUUID(),
                UUID.randomUUID(),
                UUID.randomUUID(),
                n == 22 ? "Rare 100%" : "Produit " + n);
    }

    private String path(UUID org) {
        return "/api/organizations/" + org + "/commerce/orders";
    }

    private record Fixture(UUID org, UUID actor, UUID order, UUID store) {}
}
