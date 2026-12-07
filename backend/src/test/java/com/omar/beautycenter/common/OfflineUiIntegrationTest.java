package com.omar.beautycenter.common;

import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.user;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest(properties = {"app.security.offline-password-policy=true",
        "spring.datasource.url=jdbc:h2:mem:offline_auth;MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1"})
@AutoConfigureMockMvc
@ActiveProfiles({"prod-local", "test"})
class OfflineUiIntegrationTest {
    @Autowired MockMvc mvc;
    @Autowired com.omar.beautycenter.user.UserRepository users;

    @Test @org.springframework.transaction.annotation.Transactional
    void oneCharacterSetupThenLoginAndRepeatedAuthenticatedReads() throws Exception {
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/setup/owner")
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"localowner\",\"displayName\":\"Owner\",\"password\":\"1\"}"))
                .andExpect(status().isCreated());
        var response = login("localowner", "1");
        var token = new com.fasterxml.jackson.databind.ObjectMapper().readTree(response).get("accessToken").asText();
        for (int i = 0; i < 20; i++) mvc.perform(get("/api/v1/auth/me")
                .header("Authorization", "Bearer " + token)).andExpect(status().isOk());
    }

    @Test @org.springframework.transaction.annotation.Transactional
    void legacyBcryptStillAuthenticates() throws Exception {
        String hash = new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder(12).encode("Legacy-password");
        users.saveAndFlush(new com.omar.beautycenter.user.User("legacy", "Legacy", hash, true,
                java.util.Set.of(com.omar.beautycenter.role.Role.RECEPTIONIST)));
        for (int i = 0; i < 6; i++) {
            mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/auth/login")
                    .contentType(MediaType.APPLICATION_JSON).content("{\"username\":\"legacy\",\"password\":\"wrong\"}"))
                    .andExpect(status().isUnauthorized());
        }
        login("legacy", "Legacy-password");
    }

    private String login(String username, String password) throws Exception {
        return mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/v1/auth/login")
                .contentType(MediaType.APPLICATION_JSON).content(new com.fasterxml.jackson.databind.ObjectMapper()
                        .writeValueAsString(java.util.Map.of("username", username, "password", password))))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
    }

    @Test void publicRoutesRenderTheShellWithoutWeakeningApiOrAssetHandling() throws Exception {
        for (String path : new String[]{"/setup", "/sales/invoices/42/edit"}) {
            mvc.perform(get(path)).andExpect(status().isOk())
                    .andExpect(content().contentTypeCompatibleWith(MediaType.TEXT_HTML));
        }
        mvc.perform(get("/api/v1/users")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/v1/no-such-endpoint").with(user("reader"))).andExpect(status().isNotFound());
        mvc.perform(get("/assets/missing.js")).andExpect(status().isNotFound());
        mvc.perform(get("/api/v1/setup/status").header("Origin", "https://not-local.invalid"))
                .andExpect(status().isForbidden());
    }
}
