package io.taskflow.worker;

import java.time.Duration;

public final class Backoff {
    private Backoff() {}
    public static Duration delay(int cycleAttempt, Duration base, Duration cap) {
        long multiplier = 1L << Math.clamp(cycleAttempt - 1, 0, 30);
        long limit = cap.toMillis();
        long start = base.toMillis();
        return Duration.ofMillis(multiplier > limit / start ? limit : start * multiplier);
    }
}
