package com.bimap.core;

import module java.base;

import com.bimap.model.Area;
import org.springframework.context.annotation.Configuration;
import org.springframework.format.FormatterRegistry;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.mvc.WebContentInterceptor;

@Configuration
public class WebConfig implements WebMvcConfigurer {

    private static final String[] DATA = {"/catalogue", "/places", "/assets", "/assets/*"};

    private final RequestCounter counter;
    private final BodySize bodySize;

    public WebConfig(RequestCounter counter, BodySize bodySize) {
        this.counter = counter;
        this.bodySize = bodySize;
    }

    @Override
    public void addFormatters(FormatterRegistry registry) {
        registry.addConverter(String.class, Area.class, WebConfig::area);
    }

    private static Area area(String text) {
        if (text.isBlank()) return null;
        var numbers = Arrays.stream(text.split(",")).map(Double::valueOf).toList();
        return new Area("Polygon", List.of(numbers.stream().gather(Gatherers.windowFixed(2)).toList()));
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
