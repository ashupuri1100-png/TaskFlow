package io.taskflow.service;

import io.taskflow.dto.AuthDtos.*;
import io.taskflow.entity.User;
import io.taskflow.exception.ApiException;
import io.taskflow.repository.UserRepository;
import io.taskflow.security.TokenService;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;

@Service
@Transactional(readOnly = true)
public class AuthService {
    private final UserRepository users;
    private final PasswordEncoder passwords;
    private final TokenService tokens;
    private final String dummyHash;

    public AuthService(UserRepository users, PasswordEncoder passwords, TokenService tokens) {
        this.users = users;
        this.passwords = passwords;
        this.tokens = tokens;
        this.dummyHash = passwords.encode(UUID.randomUUID().toString());
    }

    @Transactional
    public Session register(Register input) {
        checkLength(input.password());
        String name = input.name().strip();
        if (name.isEmpty() || name.codePoints().anyMatch(Character::isISOControl)) {
            throw ApiException.field("name", "Enter a name without control characters.");
        }
        String email = email(input.email());
        UUID id = UUID.randomUUID();
        Instant now = Instant.now();
        if (users.insert(id, name, email, passwords.encode(input.password()), now) == 0) {
            throw ApiException.conflict("An account with this email already exists.");
        }
        return tokens.issue(new Profile(id, name, email, now));
    }

    public Session login(Login input) {
        checkLength(input.password());
        var account = users.findByEmail(email(input.email()));
        boolean matches = passwords.matches(input.password(), account.map(User::getPasswordHash).orElse(dummyHash));
        if (!matches || account.isEmpty()) throw ApiException.unauthenticated("Incorrect email or password.");
        return tokens.issue(view(account.get()));
    }

    public Profile profile(UUID id) {
        return users.findById(id).map(AuthService::view).orElseThrow(() -> ApiException.unauthenticated("Account is not available."));
    }
    private static Profile view(User user) { return new Profile(user.getId(), user.getName(), user.getEmail(), user.getCreatedAt()); }
    private static String email(String value) { return value.strip().toLowerCase(Locale.ROOT); }
    private static void checkLength(String value) {
        if (value.getBytes(StandardCharsets.UTF_8).length > 72) throw ApiException.field("password", "Use a password no longer than 72 UTF-8 bytes.");
    }
}
