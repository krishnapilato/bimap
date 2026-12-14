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

    private final Map<String, Integer> clients = new HashMap<>();
    private final Limits limits;
    private final Clock clock;
    private long minute;
    private long served;
    private long refused;

    public RequestCounter(Limits limits, Clock clock) {
        this.limits = limits;
        this.clock = clock;
    }

    public record Totals(long served, long refused) { }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if (!admit(request.getRemoteAddr(), request.getUserPrincipal() != null)) throw tooMany();
        return true;
    }

    public synchronized Totals totals() {
        return new Totals(served, refused);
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

    private ErrorResponseException tooMany() {
        var refusal = new ErrorResponseException(HttpStatus.TOO_MANY_REQUESTS);
        refusal.setDetail("Too many requests. Try again in a minute.");
        refusal.getHeaders().set(HttpHeaders.RETRY_AFTER, String.valueOf(60 - clock.instant().getEpochSecond() % 60));
        return refusal;
    }
}
