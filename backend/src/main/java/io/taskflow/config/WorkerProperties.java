package io.taskflow.config;

import jakarta.validation.constraints.*;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;
import java.time.Duration;

@Validated
@ConfigurationProperties("taskflow.worker")
public record WorkerProperties(boolean enabled, @Min(1) @Max(64) int threads, @Min(50) long pollMs,
                               @Min(100) long reapMs, @Min(1) int ageSeconds, @NotNull Duration lease,
                               @Min(1) @Max(10) int defaultAttempts, @NotNull Duration baseBackoff,
                               @NotNull Duration maxBackoff) {
    @AssertTrue(message = "Lease must be at least 5 seconds, with a positive and bounded backoff range")
    public boolean isDurationsValid() {
        return lease != null && lease.compareTo(Duration.ofSeconds(5)) >= 0 && lease.compareTo(Duration.ofDays(1)) <= 0
            && baseBackoff != null && baseBackoff.compareTo(Duration.ofMillis(1)) >= 0 && maxBackoff != null
            && maxBackoff.compareTo(baseBackoff) >= 0 && maxBackoff.compareTo(Duration.ofDays(1)) <= 0;
    }
}
