package com.bimap.controller;

import com.bimap.core.LoginAttempts;
import com.bimap.model.User;
import com.bimap.service.TokenService;
import com.bimap.service.UserService;
import com.bimap.validation.BcryptSize;
import com.bimap.validation.EmailAddress;
import com.bimap.validation.PersonName;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.server.resource.InvalidBearerTokenException;

@RestController
@RequestMapping("/auth")
@SecurityRequirements
public class AuthController {

    private final UserService users;
    private final TokenService tokens;
    private final LoginAttempts loginAttempts;

    public AuthController(UserService users, TokenService tokens, LoginAttempts loginAttempts) {
        this.users = users;
        this.tokens = tokens;
        this.loginAttempts = loginAttempts;
    }

    record LoginRequest(@NotBlank @EmailAddress String email, @NotBlank @Size(max = 72) @BcryptSize String password) { }

    record SignupRequest(
            @NotBlank @PersonName String name,
            @NotBlank @PersonName String surname,
            @NotBlank @EmailAddress String email,
            @NotBlank @Size(min = 8, max = 72) @BcryptSize String password) { }

    record UserView(Long id, String name, String surname, String email, User.Role role) { }

    record LoginResponse(String token, UserView user) { }

    @PostMapping("/login")
    LoginResponse login(@Valid @RequestBody LoginRequest request, HttpServletRequest http) {
        var attempt = loginAttempts.reserve(http.getRemoteAddr());
        var user = users.authenticate(request.email(), request.password());
        attempt.succeeded();
        return responseFor(user);
    }

    @PostMapping("/signup")
    @ResponseStatus(HttpStatus.CREATED)
    LoginResponse signup(@Valid @RequestBody SignupRequest request, HttpServletRequest http) {
        loginAttempts.reserve(http.getRemoteAddr());
        return responseFor(users.create(request.name(), request.surname(), request.email(), request.password(), User.Role.USER, true));
    }

    /** Swaps a valid token for a fresh one, so an active session does not end mid-task. */
    @PostMapping("/refresh")
    @SecurityRequirement(name = "bearerAuth")
    LoginResponse refresh(@AuthenticationPrincipal Jwt jwt) {
        return users.findById(Long.parseLong(jwt.getSubject()))
                .map(this::responseFor)
                .orElseThrow(() -> new InvalidBearerTokenException("The account is no longer active."));
    }

    private LoginResponse responseFor(User user) {
        return new LoginResponse(tokens.issue(user), new UserView(user.getId(), user.getName(), user.getSurname(), user.getEmail(), user.getRole()));
    }
}
