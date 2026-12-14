package com.bimap;

import com.jayway.jsonpath.JsonPath;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
abstract class ApiTest {

    static final String SITE = "http://localhost:4200";
    static final SoftPasskey PASSKEY = new SoftPasskey();

    @Autowired
    protected MockMvc mvc;

    @DynamicPropertySource
    static void owner(DynamicPropertyRegistry properties) {
        properties.add("app.owner.passkeys", PASSKEY::registration);
    }

    protected String challenge() throws Exception {
        return JsonPath.read(mvc.perform(get("/auth/passkey")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString(), "$.challenge");
    }

    protected String ownerToken() throws Exception {
        var answer = PASSKEY.answer(challenge(), SITE, "localhost", SoftPasskey.PRESENT | SoftPasskey.VERIFIED);
        var body = mvc.perform(post("/auth/passkey").contentType(MediaType.APPLICATION_JSON).content(answer))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        return "Bearer " + JsonPath.<String>read(body, "$.token");
    }
}
