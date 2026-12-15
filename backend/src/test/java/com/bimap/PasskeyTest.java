package com.bimap;

import module java.base;

import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.ResultActions;

import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class PasskeyTest extends ApiTest {

    private static final int BOTH = SoftPasskey.PRESENT | SoftPasskey.VERIFIED;

    @Test
    void theOwnersPasskeyOpensTheOwnerPage() throws Exception {
        mvc.perform(get("/owner").header(HttpHeaders.AUTHORIZATION, ownerToken())).andExpect(status().isOk())
                .andExpect(jsonPath("$.limits.owner.spots").value(10_000)).andExpect(jsonPath("$.source.licence").value("CC BY 4.0"));
        mvc.perform(get("/owner")).andExpect(status().isUnauthorized());
    }

    @Test
    void asksForTheUserToBeVerifiedAndIsNeverCached() throws Exception {
        mvc.perform(get("/auth/passkey")).andExpect(jsonPath("$.userVerification").value("required"))
                .andExpect(header().string(HttpHeaders.CACHE_CONTROL, containsString("no-store")));
    }

    @Test
    void anAnswerWorksOnlyOnce() throws Exception {
        var answer = PASSKEY.answer(challenge(), SITE, "localhost", BOTH);
        signIn(answer).andExpect(status().isOk());
        signIn(answer).andExpect(status().isUnauthorized());
    }

    @Test
    void refusesAnAnswerMadeForAnotherSite() throws Exception {
        signIn(PASSKEY.answer(challenge(), "https://bimap.example", "localhost", BOTH)).andExpect(status().isUnauthorized());
        signIn(PASSKEY.answer(challenge(), SITE, "bimap.example", BOTH)).andExpect(status().isUnauthorized());
    }

    @Test
    void refusesAnUnverifiedUserAnotherKeyAndAnInventedChallenge() throws Exception {
        signIn(PASSKEY.answer(challenge(), SITE, "localhost", SoftPasskey.PRESENT)).andExpect(status().isUnauthorized());
        signIn(new SoftPasskey().answer(challenge(), SITE, "localhost", BOTH)).andExpect(status().isUnauthorized());
        var invented = Base64.getUrlEncoder().withoutPadding().encodeToString(new byte[64]);
        signIn(PASSKEY.answer(invented, SITE, "localhost", BOTH)).andExpect(status().isUnauthorized());
    }

    @Test
    void refusesWhatIsNotAnAnswer() throws Exception {
        signIn("{}").andExpect(status().isUnauthorized());
        signIn("not json").andExpect(status().isUnauthorized());
        signIn("x".repeat(10_001)).andExpect(status().isBadRequest());
    }

    @Test
    void refusesForgedTokens() throws Exception {
        for (var token : List.of("Bearer x", "Bearer eyJhbGciOiJub25lIn0.eyJzdWIiOiJvd25lciJ9.", ownerToken() + "x")) {
            mvc.perform(get("/owner").header(HttpHeaders.AUTHORIZATION, token)).andExpect(status().isUnauthorized());
        }
    }

    private ResultActions signIn(String answer) throws Exception {
        return mvc.perform(post("/auth/passkey").contentType(MediaType.APPLICATION_JSON).content(answer));
    }
}
