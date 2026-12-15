package com.bimap.core;

import module java.base;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.servlet.HandlerInterceptor;

@Component
public class RequestCounter implements HandlerInterceptor {

    private static final int MAX_CLIENTS = 10_000;
    private static final long DAY = 86_400;

    private final Map<String, Integer> clients = new HashMap<>();
    private final Limits limits;
    private final Clock clock;
    private final LongSupplier sent;
    private long minute;
    private long served;
    private long refused;
    private long day;
    private long requestsToday;
    private long sentBeforeToday;

    public RequestCounter(Limits limits, Clock clock, LongSupplier sent) {
        this.limits = limits;
        this.clock = clock;
        this.sent = sent;
    }

    public record Totals(long served, long refused) { }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        var owner = request.getUserPrincipal() != null;
        if (!owner && !today()) throw refusal("BiMap has reached its limit for today. It will be back tomorrow.", DAY - clock.instant().getEpochSecond() % DAY);
        if (!admit(request.getRemoteAddr(), owner)) throw refusal("Too many requests. Try again in a minute.", 60 - clock.instant().getEpochSecond() % 60);
        return true;
    }

    public synchronized Totals totals() {
        return new Totals(served, refused);
    }

    private synchronized boolean today() {
        var current = clock.instant().getEpochSecond() / DAY;
        if (current != day) {
            day = current;
            requestsToday = 0;
            sentBeforeToday = sent.getAsLong();
        }
        requestsToday++;
        var within = requestsToday <= limits.requestsPerDay() && sent.getAsLong() - sentBeforeToday < limits.bytesPerDay();
        if (!within) refused++;
        return within;
    }

    private synchronized boolean admit(String client, boolean owner) {
        var current = clock.instant().getEpochSecond() / 60;
        if (current != minute) {
            clients.clear();
            minute = current;
        }
        var known = clients.size() < MAX_CLIENTS || clients.containsKey(client);
        var admitted = owner || known && clients.merge(client, 1, Integer::sum) <= limits.requestsPerMinute();
        if (admitted) served++;
        else refused++;
        return admitted;
    }

    private static ErrorResponseException refusal(String detail, long seconds) {
        var refusal = new ErrorResponseException(HttpStatus.TOO_MANY_REQUESTS);
        refusal.setDetail(detail);
        refusal.getHeaders().set(HttpHeaders.RETRY_AFTER, String.valueOf(seconds));
        return refusal;
    }
}
