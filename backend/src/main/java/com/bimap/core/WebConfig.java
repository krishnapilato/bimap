package com.bimap.core;

import module java.base;

import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.mvc.WebContentInterceptor;

@Configuration
public class WebConfig implements WebMvcConfigurer {

    private static final String[] DATA = {"/catalogue", "/assets", "/assets/*"};

    private final RequestCounter counter;
    private final BodySize bodySize;

    public WebConfig(RequestCounter counter, BodySize bodySize) {
        this.counter = counter;
        this.bodySize = bodySize;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        var cache = new WebContentInterceptor();
        cache.addCacheMapping(CacheControl.maxAge(Duration.ofHours(1)).cachePublic(), DATA);
        registry.addInterceptor(counter).excludePathPatterns("/error");
        registry.addInterceptor(bodySize);
        registry.addInterceptor(cache).addPathPatterns(DATA);
    }
}
