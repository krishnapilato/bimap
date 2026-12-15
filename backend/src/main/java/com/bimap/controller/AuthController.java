package com.bimap.controller;

import com.bimap.service.PasskeyService;
import com.bimap.service.TokenService;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import jakarta.validation.constraints.Size;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
@SecurityRequirements
public class AuthController {

    private final PasskeyService passkeys;
    private final TokenService tokens;

    public AuthController(PasskeyService passkeys, TokenService tokens) {
        this.passkeys = passkeys;
        this.tokens = tokens;
    }

    record SignedIn(String token, long expiresIn) { }

    @GetMapping("/auth/passkey")
    PasskeyService.Options options() {
        return passkeys.options();
    }

    @PostMapping("/auth/passkey")
    SignedIn signIn(@RequestBody @Size(max = 10_000) String response) {
        passkeys.verify(response);
        return new SignedIn(tokens.issue(), TokenService.VALIDITY.toSeconds());
    }
}
