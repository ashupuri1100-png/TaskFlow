package io.taskflow.entity;

import com.fasterxml.jackson.databind.JsonNode;
import io.taskflow.enums.*;
import jakarta.persistence.*;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "jobs")
public class Job {
    @Id private UUID id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "user_id") private User user;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 24) private JobType type;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 20) private JobStatus status;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 12) private JobPriority priority;
    @JdbcTypeCode(SqlTypes.JSON) @Column(nullable = false) private JsonNode payload;
    @JdbcTypeCode(SqlTypes.JSON) private JsonNode result;
    @Column(length = 128) private String idempotencyKey;
    private int attemptCount;
    private int cycleAttempts;
    private int maxAttempts;
    private Instant createdAt;
    private Instant updatedAt;
    private Instant availableAt;
    private Instant startedAt;
    private Instant completedAt;
    @Column(length = 1000) private String lastError;
    private UUID runToken;
    private Instant leaseUntil;

    protected Job() {}
    public void claim(UUID token, Instant now, Instant expires) {
        status = JobStatus.RUNNING;
        runToken = token;
        leaseUntil = expires;
        if (startedAt == null) startedAt = now;
        updatedAt = now;
        attemptCount++;
        cycleAttempts++;
    }
    public void complete(JsonNode output, Instant now) {
        result = output;
        finish(JobStatus.COMPLETED, null, now);
    }
    public void finish(JobStatus next, String error, Instant now) {
        status = next;
        lastError = error;
        completedAt = now;
        release(now);
    }
    public void scheduleRetry(String error, Instant available, Instant now) {
        status = JobStatus.RETRY_WAIT;
        lastError = error;
        availableAt = available;
        release(now);
    }
    public void manualRetry(Instant now) {
        status = JobStatus.PENDING;
        availableAt = now;
        startedAt = null;
        completedAt = null;
        lastError = null;
        result = null;
        cycleAttempts = 0;
        release(now);
    }
    private void release(Instant now) {
        updatedAt = now;
        runToken = null;
        leaseUntil = null;
    }
    public UUID getId() { return id; }
    public JobType getType() { return type; }
    public JobStatus getStatus() { return status; }
    public JobPriority getPriority() { return priority; }
    public JsonNode getPayload() { return payload; }
    public JsonNode getResult() { return result; }
    public String getIdempotencyKey() { return idempotencyKey; }
    public int getAttemptCount() { return attemptCount; }
    public int getCycleAttempts() { return cycleAttempts; }
    public int getMaxAttempts() { return maxAttempts; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
    public Instant getAvailableAt() { return availableAt; }
    public Instant getStartedAt() { return startedAt; }
    public Instant getCompletedAt() { return completedAt; }
    public String getLastError() { return lastError; }
    public UUID getRunToken() { return runToken; }
    public Instant getLeaseUntil() { return leaseUntil; }
}
