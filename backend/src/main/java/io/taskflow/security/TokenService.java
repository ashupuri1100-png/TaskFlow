package io.taskflow.security;

import io.taskflow.dto.AuthDtos.Profile;
import io.taskflow.dto.AuthDtos.Session;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.stereotype.Service;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.List;

@Service
public class TokenService {
    public static final String ISSUER = "taskflow";
    public static final String AUDIENCE = "taskflow-api";
    private final JwtEncoder encoder;
    private final JwtProperties properties;

    public TokenService(JwtEncoder encoder, JwtProperties properties) { this.encoder = encoder; this.properties = properties; }

    public Session issue(Profile profile) {
        Instant now = Instant.now().truncatedTo(ChronoUnit.SECONDS);
        Instant expiry = now.plus(properties.ttl());
        var claims = JwtClaimsSet.builder().issuer(ISSUER).subject(profile.id().toString())
            .audience(List.of(AUDIENCE)).issuedAt(now).expiresAt(expiry).build();
        String token = encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims)).getTokenValue();
        return new Session(token, "Bearer", expiry, profile);
    }
}
