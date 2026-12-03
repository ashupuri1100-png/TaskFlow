package io.taskflow.security;

import org.springframework.boot.context.properties.ConfigurationProperties;
import java.time.Duration;

@ConfigurationProperties("taskflow.jwt")
public record JwtProperties(String secret, Duration ttl) {
    public JwtProperties {
        if (ttl == null || ttl.compareTo(Duration.ofSeconds(30)) < 0 || ttl.compareTo(Duration.ofDays(1)) > 0) {
            throw new IllegalArgumentException("JWT_TTL must be between PT30S and P1D");
        }
    }
}
