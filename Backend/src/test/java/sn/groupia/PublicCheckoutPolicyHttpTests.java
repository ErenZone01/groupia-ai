package sn.groupia;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.MockMvc;
import tools.jackson.databind.json.JsonMapper;

@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class PublicCheckoutPolicyHttpTests {
    @Autowired MockMvc mvc;
    @Autowired JsonMapper json;
    private static final String PATH = "/api/public/checkout/payment-policy";

    @Test
    void anonymousCapabilityIsMinimalReadOnlyUncachedAndDisabledByDefault() throws Exception {
        for (var type : new String[] {"ORDER", "DIRECT_ORDER"}) {
            String body =
                    mvc.perform(get(PATH).param("type", type))
                            .andExpect(status().isOk())
                            .andExpect(header().string("Cache-Control", "no-store"))
                            .andExpect(jsonPath("$.available").value(false))
                            .andExpect(jsonPath("$.customerEmailRequired").value(true))
                            .andReturn()
                            .getResponse()
                            .getContentAsString();
            assertThat(json.readTree(body).propertyNames())
                    .containsExactlyInAnyOrder("provider", "available", "customerEmailRequired");
            assertThat(body).doesNotContain("@", "approval", "address", "organizationId");
        }
        mvc.perform(get(PATH).param("type", "SUBSCRIPTION_INVOICE"))
                .andExpect(status().isBadRequest());
        mvc.perform(get(PATH).param("type", "invalid")).andExpect(status().isBadRequest());
        mvc.perform(post(PATH).param("type", "ORDER")).andExpect(status().isUnauthorized());
    }
}
