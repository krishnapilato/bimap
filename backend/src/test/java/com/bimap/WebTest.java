package com.bimap;

import module java.base;

import com.bimap.core.Limits;
import com.bimap.core.RequestCounter;
import org.apache.catalina.connector.ResponseFacade;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.servlet.HandlerMapping;
import org.springframework.web.servlet.mvc.method.annotation.RequestMappingHandlerMapping;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.options;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

class WebTest extends ApiTest {

    @Autowired
    @Qualifier("requestMappingHandlerMapping")
    private RequestMappingHandlerMapping routes;

    @Test
    void browsersGetAGenericErrorPage() throws Exception {
        mvc.perform(get("/missing/deep/page").accept(MediaType.TEXT_HTML)).andExpect(status().isNotFound())
                .andExpect(content().string(containsString("This page isn't available.")))
                .andExpect(content().string(not(containsString("missing/deep/page"))));
        mvc.perform(get("/owner").accept(MediaType.TEXT_HTML)).andExpect(status().isUnauthorized()).andExpect(header().exists(HttpHeaders.WWW_AUTHENTICATE));
    }

    @Test
    void onlyTheSiteMayCallTheApiFromABrowser() throws Exception {
        mvc.perform(options("/nearby").header(HttpHeaders.ORIGIN, SITE).header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST"))
                .andExpect(status().isOk()).andExpect(header().string(HttpHeaders.ACCESS_CONTROL_ALLOW_ORIGIN, SITE));
        mvc.perform(options("/nearby").header(HttpHeaders.ORIGIN, "https://bimap.example").header(HttpHeaders.ACCESS_CONTROL_REQUEST_METHOD, "POST"))
                .andExpect(status().isForbidden());
    }

    @Test
    void sendsTheSecurityHeadersAndHidesInternals() throws Exception {
        mvc.perform(get("/")).andExpect(status().isOk()).andExpect(header().string("Content-Security-Policy", containsString("default-src 'none'")))
                .andExpect(header().string("X-Content-Type-Options", "nosniff"));
        mvc.perform(get("/actuator/env")).andExpect(status().isNotFound());
        mvc.perform(get("/actuator/health")).andExpect(status().isOk()).andExpect(content().string(not(containsString("SQLite"))));
    }

    @Test
    void everyRouteIsDeclaredHereAndNoneRegistersPasskeys() {
        var found = routes.getHandlerMethods().keySet().stream()
                .flatMap(route -> route.getPathPatternsCondition().getPatternValues().stream()
                        .map(path -> route.getMethodsCondition().getMethods() + " " + path)).collect(Collectors.toCollection(TreeSet::new));
        found.removeIf(route -> route.contains("/v3/api-docs") || route.contains("/swagger-ui") || route.contains("/error"));
        assertThat(found).containsExactlyInAnyOrder(
                "[GET] /catalogue", "[GET] /places", "[GET] /assets", "[GET] /assets/map", "[GET] /assets/{ref}", "[POST] /assets/within",
                "[GET] /export", "[POST] /nearby", "[GET] /auth/passkey", "[POST] /auth/passkey", "[GET] /owner");
    }

    @Test
    void refusesEveryOtherWriteEvenToTheOwner() throws Exception {
        for (var path : List.of("/auth/passkey/register", "/webauthn/register", "/webauthn/register/options", "/owner", "/catalogue")) {
            mvc.perform(post(path)).andExpect(status().isUnauthorized());
            mvc.perform(post(path).header(HttpHeaders.AUTHORIZATION, ownerToken())).andExpect(status().is4xxClientError());
        }
    }

    @Test
    void countsRequestsPerClientAndMinute() {
        var clock = mock(Clock.class);
        var start = Instant.parse("2026-12-14T10:00:30Z");
        when(clock.instant()).thenReturn(start);
        var counter = new RequestCounter(limits(2, 100, 100), clock, () -> 0);
        visit(counter, "a");
        visit(counter, "a");
        assertThatThrownBy(() -> visit(counter, "a")).isInstanceOfSatisfying(ErrorResponseException.class, refusal -> {
            assertThat(refusal.getStatusCode().value()).isEqualTo(429);
            assertThat(refusal.getHeaders().getFirst(HttpHeaders.RETRY_AFTER)).isEqualTo("30");
        });
        visit(counter, "b");
        when(clock.instant()).thenReturn(start.plusSeconds(30));
        visit(counter, "a");
        assertThat(counter.totals()).isEqualTo(new RequestCounter.Totals(4, 1));
    }

    @Test
    void stopsVisitorsForTheDayAfterTheirShareOfRequestsOrData() {
        var clock = mock(Clock.class);
        var start = Instant.parse("2026-12-14T23:59:00Z");
        when(clock.instant()).thenReturn(start);
        var sent = new AtomicLong(5000);
        var counter = new RequestCounter(limits(100, 100, 3), clock, sent::get);
        visit(counter, "a");
        visit(counter, "b");
        sent.addAndGet(1000);
        assertThatThrownBy(() -> visit(counter, "c")).isInstanceOfSatisfying(ErrorResponseException.class, refusal ->
                assertThat(refusal.getHeaders().getFirst(HttpHeaders.RETRY_AFTER)).isEqualTo("60"));
        var owner = new MockHttpServletRequest();
        owner.setUserPrincipal(() -> "owner");
        counter.preHandle(owner, new MockHttpServletResponse(), counter);
        when(clock.instant()).thenReturn(start.plusSeconds(60));
        visit(counter, "c");
        visit(counter, "c");
        visit(counter, "c");
        assertThatThrownBy(() -> visit(counter, "d")).isInstanceOf(ErrorResponseException.class);
    }

    @Test
    void aClientThatInsistsUsesUpOnlyItsOwnShare() {
        var clock = mock(Clock.class);
        var start = Instant.parse("2026-12-14T10:00:00Z");
        when(clock.instant()).thenReturn(start);
        var counter = new RequestCounter(limits(3, 4, 5), clock, () -> 0);
        for (var time = 0; time < 3; time++) visit(counter, "2001:db8:1:1::1");
        for (var time = 0; time < 10; time++) refused(counter, "2001:db8:1:1::" + (time + 2));
        when(clock.instant()).thenReturn(start.plusSeconds(60));
        visit(counter, "2001:db8:1:1:ffff::1");
        refused(counter, "2001:db8:1:1::1");
        visit(counter, "2001:db8:1:2::1");
        refused(counter, "192.0.2.1");
    }

    @Test
    void aHeavyRequestCostsMoreAndWorkingTimeRunsOut() {
        var clock = mock(Clock.class);
        var start = Instant.parse("2026-12-14T10:00:00Z");
        when(clock.instant()).thenReturn(start);
        var counter = new RequestCounter(limits(12, 100, 100), clock, () -> 0);
        var export = new MockHttpServletRequest();
        export.setAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE, "/export");
        counter.preHandle(export, new MockHttpServletResponse(), counter);
        refused(counter, export.getRemoteAddr());
        visit(counter, "a");
        when(clock.instant()).thenReturn(start.plusSeconds(10));
        counter.afterCompletion(export, new MockHttpServletResponse(), counter, null);
        refused(counter, "a");
    }

    @Test
    void whatAClientReceivesCountsToo() {
        var clock = mock(Clock.class);
        when(clock.instant()).thenReturn(Instant.parse("2026-12-14T10:00:00Z"));
        var counter = new RequestCounter(limits(100, 10, 100), clock, () -> 0);
        var request = new MockHttpServletRequest();
        var response = mock(ResponseFacade.class);
        when(response.getContentWritten()).thenReturn(90_000L);
        counter.preHandle(request, response, counter);
        counter.afterCompletion(request, response, counter, null);
        refused(counter, request.getRemoteAddr());
        visit(counter, "a");
    }

    @Test
    void refusesALargeBodyBeforeReadingIt() throws Exception {
        mvc.perform(post("/assets/within").contentType(MediaType.APPLICATION_JSON).content(new byte[100_001])).andExpect(status().isContentTooLarge());
        mvc.perform(post("/nearby").contentType("text/csv").content(new byte[2_000_001])).andExpect(status().isContentTooLarge());
        mvc.perform(post("/assets/within").contentType(MediaType.APPLICATION_JSON)).andExpect(status().isLengthRequired());
    }

    /** Ten seconds of work and 1,000 bytes a day; a heavy request costs 12. */
    private static Limits limits(int perMinute, int clientPerDay, int perDay) {
        return new Limits(perMinute, clientPerDay, 12, perDay, 10, 1000, 0, 0, null, null);
    }

    private static void visit(RequestCounter counter, String client) {
        var request = new MockHttpServletRequest();
        request.setRemoteAddr(client);
        counter.preHandle(request, new MockHttpServletResponse(), counter);
    }

    private static void refused(RequestCounter counter, String client) {
        assertThatThrownBy(() -> visit(counter, client)).isInstanceOf(ErrorResponseException.class);
    }
}
