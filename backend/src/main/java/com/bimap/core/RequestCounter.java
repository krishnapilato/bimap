package com.bimap.core;

import module java.base;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.apache.catalina.connector.ResponseFacade;
import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.HandlerMapping;
import org.springframework.web.util.WebUtils;

/** Refuses a request before any work is done, when its visitor or the day has used what the free tier allows. */
@Component
public class RequestCounter implements HandlerInterceptor {

    private static final int MAX_CLIENTS = 10_000;
    private static final int DAY = 86_400;
    private static final int IPV6_NETWORK_BYTES = 8;
    /** Cloud Run rounds up to this what a request keeps the machine busy. */
    private static final long SHORTEST_MILLIS = 100;
    /** This much data counts as one more request of the client's day. */
    private static final int BYTES_PER_REQUEST = 10_000;
    private static final String STARTED = RequestCounter.class.getName();
    /** They read a file, many records or a signature. */
    private static final Set<String> HEAVY = Set.of("/assets/within", "/export", "/nearby", "/auth/passkey");

    private final Map<String, Integer> minuteClients = new HashMap<>();
    private final Map<String, Integer> dayClients = new HashMap<>();
    private final Limits limits;
    private final Clock clock;
    private final LongSupplier sent;
    private long minute;
    private long served;
    private long refused;
    private long day;
    private long requestsToday;
    private long millisToday;
    private long sentBeforeToday;

    public RequestCounter(Limits limits, Clock clock, LongSupplier sent) {
        this.limits = limits;
        this.clock = clock;
        this.sent = sent;
    }

    public record Totals(long served, long refused) { }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        var now = clock.instant();
        request.setAttribute(STARTED, now);
        // The matched route, not the address: an address can be written in several ways.
        var heavy = HEAVY.contains(String.valueOf(request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE)));
        admit(client(request.getRemoteAddr()), heavy ? limits.heavyCost() : 1, request.getUserPrincipal() != null, now.getEpochSecond());
        return true;
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response, Object handler, @Nullable Exception exception) {
        if (!(request.getAttribute(STARTED) instanceof Instant started)) return;
        var tomcat = WebUtils.getNativeResponse(response, ResponseFacade.class);
        worked(client(request.getRemoteAddr()), Duration.between(started, clock.instant()).toMillis(), tomcat == null ? 0 : tomcat.getContentWritten());
    }

    public synchronized Totals totals() {
        return new Totals(served, refused);
    }

    /** What a client was sent counts too: a few large files would otherwise use up everyone's data for the day. */
    private synchronized void worked(String client, long millis, long bytes) {
        millisToday += Math.max(SHORTEST_MILLIS, millis);
        dayClients.computeIfPresent(client, (_, used) -> used + (int) (bytes / BYTES_PER_REQUEST));
    }

    private synchronized void admit(String client, int cost, boolean owner, long now) {
        start(now);
        if (!owner) {
            var nextMinute = 60 - now % 60;
            var tomorrow = DAY - now % DAY;
            if (!take(minuteClients, client, cost, limits.requestsPerMinute())) throw refusal("Too many requests. Try again in a minute.", nextMinute);
            if (isSpent()) throw refusal("BiMap has reached its limit for today. It will be back tomorrow.", tomorrow);
            if (!take(dayClients, client, cost, limits.clientPerDay())) throw refusal("You have reached your limit for today. Try again tomorrow.", tomorrow);
        }
        requestsToday++;
        served++;
    }

    private void start(long now) {
        if (now / 60 != minute) {
            minute = now / 60;
            minuteClients.clear();
        }
        if (now / DAY != day) {
            day = now / DAY;
            dayClients.clear();
            requestsToday = 0;
            millisToday = 0;
            sentBeforeToday = sent.getAsLong();
        }
    }

    private boolean isSpent() {
        return requestsToday >= limits.requestsPerDay() || millisToday >= limits.secondsPerDay() * 1000L
                || sent.getAsLong() - sentBeforeToday >= limits.bytesPerDay();
    }

    /** What is refused is not counted, so a client that insists uses up nobody's share. */
    private static boolean take(Map<String, Integer> used, String client, int cost, int limit) {
        var total = used.getOrDefault(client, 0) + cost;
        if (total > limit || used.size() >= MAX_CLIENTS && !used.containsKey(client)) return false;
        used.put(client, total);
        return true;
    }

    /** One home has a whole network of IPv6 addresses, and could use a new one for every request: they count as one client. */
    private static String client(String address) {
        try {
            var bytes = InetAddress.ofLiteral(address).getAddress();
            return HexFormat.of().formatHex(bytes, 0, Math.min(bytes.length, IPV6_NETWORK_BYTES));
        } catch (IllegalArgumentException _) {
            return address;
        }
    }

    private ErrorResponseException refusal(String detail, long seconds) {
        refused++;
        var refusal = new ErrorResponseException(HttpStatus.TOO_MANY_REQUESTS);
        refusal.setDetail(detail);
        refusal.getHeaders().set(HttpHeaders.RETRY_AFTER, String.valueOf(seconds));
        return refusal;
    }
}
