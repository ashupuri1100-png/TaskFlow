package io.taskflow.worker;

import com.fasterxml.jackson.databind.JsonNode;
import io.taskflow.config.WorkerProperties;
import io.taskflow.entity.*;
import io.taskflow.enums.*;
import io.taskflow.repository.*;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.Optional;
import java.util.UUID;

@Service
public class QueueTransactions {
    private final JobRepository jobs;
    private final JobAttemptRepository attempts;
    private final JobEventRepository events;
    private final WorkerProperties config;
    private final JdbcTemplate jdbc;

    public QueueTransactions(JobRepository jobs, JobAttemptRepository attempts, JobEventRepository events,
                             WorkerProperties config, JdbcTemplate jdbc) {
        this.jobs = jobs;
        this.attempts = attempts;
        this.events = events;
        this.config = config;
        this.jdbc = jdbc;
    }

    public record Claim(UUID jobId, UUID attemptId, JobType type, JsonNode payload, int cycleAttempt) {}
    public record Outcome(JsonNode output, String error, boolean permanent) {
        public static Outcome succeeded(JsonNode output) { return new Outcome(output, null, false); }
        public static Outcome failed(String error, boolean permanent) { return new Outcome(null, error, permanent); }
    }

    @Transactional
    public Optional<Claim> claim() {
        return jobs.lockNext(config.ageSeconds()).map(job -> {
            Instant now = now();
            UUID attemptId = UUID.randomUUID();
            job.claim(attemptId, now, now.plus(config.lease()));
            attempts.save(new JobAttempt(attemptId, job, job.getAttemptCount(), now));
            event(job, EventType.CLAIMED, "Execution attempt #" + job.getAttemptCount() + " started.", now);
            return new Claim(job.getId(), attemptId, job.getType(), job.getPayload().deepCopy(), job.getCycleAttempts());
        });
    }

    @Transactional
    public boolean resolve(Claim claim, Outcome outcome) {
        var current = jobs.lockById(claim.jobId());
        if (current.isEmpty()) return false;
        Job job = current.get();
        Instant now = now();
        // Fencing token and lease prevent any stale worker from overwriting a newer state.
        if (!claim.attemptId().equals(job.getRunToken()) || !job.getLeaseUntil().isAfter(now)) return false;
        JobAttempt attempt = attempts.findById(claim.attemptId()).orElseThrow();
        if (outcome.error() == null) {
            attempt.finish(AttemptStatus.SUCCEEDED, null, now);
            job.complete(outcome.output(), now);
            event(job, EventType.COMPLETED, "Job completed successfully.", now);
        } else {
            attempt.finish(AttemptStatus.FAILED, outcome.error(), now);
            fail(job, outcome.error(), outcome.permanent(), now);
        }
        return true;
    }

    @Transactional
    public int reapExpired() {
        var expired = jobs.lockExpired();
        Instant now = now();
        for (Job job : expired) {
            String error = "The worker lease expired before execution finished.";
            JobAttempt attempt = attempts.findById(job.getRunToken()).orElseThrow();
            attempt.finish(AttemptStatus.ABANDONED, error, now);
            event(job, EventType.LEASE_EXPIRED, error, now);
            fail(job, error, false, now);
        }
        return expired.size();
    }

    private void fail(Job job, String error, boolean permanent, Instant now) {
        if (permanent) {
            job.finish(JobStatus.FAILED, error, now);
            event(job, EventType.FAILED, "Job failed with a non-retryable error.", now);
        } else if (job.getCycleAttempts() >= job.getMaxAttempts()) {
            job.finish(JobStatus.DEAD_LETTER, error, now);
            event(job, EventType.DEAD_LETTERED, "Retry budget exhausted. Job sent to the dead letter queue.", now);
        } else {
            Instant available = now.plus(Backoff.delay(job.getCycleAttempts(), config.baseBackoff(), config.maxBackoff()));
            job.scheduleRetry(error, available, now);
            event(job, EventType.RETRY_SCHEDULED, "Automatic retry scheduled.", now);
        }
    }

    private Instant now() { return jdbc.queryForObject("select clock_timestamp()", (rs, row) -> rs.getObject(1, OffsetDateTime.class).toInstant()); }
    private void event(Job job, EventType type, String message, Instant now) { events.save(new JobEvent(job, type, message, now)); }
}
