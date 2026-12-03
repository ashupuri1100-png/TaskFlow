package io.taskflow.controller;

import io.taskflow.dto.AuthDtos.*;
import io.taskflow.service.AuthService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.util.UUID;

@RestController
@RequestMapping("/api/auth")
public class AuthController {
    private final AuthService auth;
    public AuthController(AuthService auth) { this.auth = auth; }

    @Operation(summary = "Create an account and issue a bearer token")
    @PostMapping("/register")
    ResponseEntity<Session> register(@Valid @RequestBody Register request) {
        return ResponseEntity.status(HttpStatus.CREATED).cacheControl(CacheControl.noStore()).body(auth.register(request));
    }

    @Operation(summary = "Sign in and issue a bearer token")
    @PostMapping("/login")
    ResponseEntity<Session> login(@Valid @RequestBody Login request) {
        return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(auth.login(request));
    }

    @SecurityRequirement(name = "bearerAuth")
    @GetMapping("/me")
    Profile me(@Parameter(hidden = true) @AuthenticationPrincipal Jwt jwt) { return auth.profile(UUID.fromString(jwt.getSubject())); }
}
