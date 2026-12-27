package com.bimap.core;

import io.swagger.v3.oas.annotations.ExternalDocumentation;
import io.swagger.v3.oas.annotations.OpenAPIDefinition;
import io.swagger.v3.oas.annotations.enums.SecuritySchemeType;
import io.swagger.v3.oas.annotations.info.Contact;
import io.swagger.v3.oas.annotations.info.Info;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.security.SecurityScheme;
import org.springframework.context.annotation.Configuration;

@Configuration
@OpenAPIDefinition(
    info = @Info(
        title = "BiMap API",
        version = "2.0.0",
        description = "Search ICCD's catalogue of Italian heritage (CC BY 4.0), as published. "
            + "Everything is open; the owner's passkey only raises the limits on files.",
        contact = @Contact(
            name = "Khova Krishna Pilato",
            email = "krishnak.pilato@gmail.com",
            url = "https://github.com/krishnapilato"
        )
    ),
    externalDocs = @ExternalDocumentation(
        description = "Source code on GitHub",
        url = "https://github.com/krishnapilato/bimap"
    ),
    security = @SecurityRequirement(name = "bearerAuth")
)
@SecurityScheme(
    name = "bearerAuth",
    type = SecuritySchemeType.HTTP,
    scheme = "bearer",
    bearerFormat = "JWT"
)
public class OpenApiConfig { }
