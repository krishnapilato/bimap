package com.bimap.core;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.security.oauth2.jwt.Jwt;

@ConfigurationProperties("app.limits")
public record Limits(int requestsPerMinute, int requestsPerDay, long bytesPerDay, int fileBytes, Files visitor, Files owner) {

    public record Files(int rows, int spots) { }

    public Files files(Jwt token) {
        return token == null ? visitor : owner;
    }
}
