package io.taskflow.entity;

import io.taskflow.enums.EventType;
import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "job_events")
public class JobEvent {
    @Id private UUID id;
    @ManyToOne(fetch = FetchType.LAZY, optional = false) @JoinColumn(name = "job_id") private Job job;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 22) private EventType type;
    @Column(nullable = false, length = 500) private String message;
    @Column(nullable = false) private Instant createdAt;

    protected JobEvent() {}
    public JobEvent(Job job, EventType type, String message, Instant now) {
        id = UUID.randomUUID();
        this.job = job;
        this.type = type;
        this.message = message;
        createdAt = now;
    }
    public UUID getId() { return id; }
    public Job getJob() { return job; }
    public EventType getType() { return type; }
    public String getMessage() { return message; }
    public Instant getCreatedAt() { return createdAt; }
}
