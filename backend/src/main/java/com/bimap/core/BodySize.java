package com.bimap.core;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.HandlerInterceptor;
import org.springframework.web.servlet.HandlerMapping;

/** Refuses a body by the size it declares, before any of it is read: read whole, a large one fills the memory. */
@Component
public class BodySize implements HandlerInterceptor {

    private final Limits limits;

    public BodySize(Limits limits) {
        this.limits = limits;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if (!"POST".equals(request.getMethod())) return true;
        var size = request.getContentLengthLong();
        if (size < 0) throw new ResponseStatusException(HttpStatus.LENGTH_REQUIRED, "The request must declare its size.");
        var file = "/nearby".equals(request.getAttribute(HandlerMapping.BEST_MATCHING_PATTERN_ATTRIBUTE));
        var most = file ? limits.fileBytes() : limits.bodyBytes();
        if (size > most) throw new ResponseStatusException(HttpStatus.CONTENT_TOO_LARGE, "The request is too large.");
        return true;
    }
}
