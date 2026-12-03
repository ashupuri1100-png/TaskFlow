package io.taskflow.entity;

import io.taskflow.enums.AttemptStatus;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "job_attempts")
public class JobAttempt {
    @Id private UUID id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "job_id") private Job job;
    @Column(nullable = false) private int number;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 16) private AttemptStatus status;
    @Column(nullable = false) private Instant startedAt;
    private Instant finishedAt;
    @Column(length = 1000) private String error;

    protected JobAttempt() {}
    public JobAttempt(UUID id, Job job, int number, Instant now) {
        this.id = id;
        this.job = job;
        this.number = number;
        status = AttemptStatus.RUNNING;
        startedAt = now;
    }
    public void finish(AttemptStatus status, String error, Instant now) {
        this.status = status;
        this.error = error;
        finishedAt = now;
    }
    public UUID getId() { return id; }
    public int getNumber() { return number; }
    public AttemptStatus getStatus() { return status; }
    public Instant getStartedAt() { return startedAt; }
    public Instant getFinishedAt() { return finishedAt; }
    public String getError() { return error; }
}
