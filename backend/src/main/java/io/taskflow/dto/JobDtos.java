package io.taskflow.dto;

import com.fasterxml.jackson.databind.JsonNode;
import io.taskflow.entity.*;
import io.taskflow.enums.*;
import jakarta.validation.constraints.*;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

public final class JobDtos {
    private JobDtos() {}
    public record Submit(@NotNull JobType type, @NotNull JsonNode payload, JobPriority priority,
                         @Min(1) @Max(10) Integer maxAttempts, @Size(max = 128) String idempotencyKey) {}
    public record JobView(UUID id, JobType type, JobStatus status, JobPriority priority, JsonNode payload, JsonNode result,
                          int attemptCount, int cycleAttempts, int maxAttempts, String idempotencyKey, Instant createdAt,
                          Instant updatedAt, Instant availableAt, Instant startedAt, Instant completedAt, String lastError) {
        public static JobView of(Job job) {
            return new JobView(job.getId(), job.getType(), job.getStatus(), job.getPriority(), job.getPayload(), job.getResult(),
                job.getAttemptCount(), job.getCycleAttempts(), job.getMaxAttempts(), job.getIdempotencyKey(), job.getCreatedAt(),
                job.getUpdatedAt(), job.getAvailableAt(), job.getStartedAt(), job.getCompletedAt(), job.getLastError());
        }
    }
    public record PageView<T>(List<T> items, int page, int size, long totalElements, int totalPages) {}
    public record AttemptView(UUID id, int number, AttemptStatus status, Instant startedAt, Instant finishedAt, String error) {
        public static AttemptView of(JobAttempt attempt) {
            return new AttemptView(attempt.getId(), attempt.getNumber(), attempt.getStatus(), attempt.getStartedAt(),
                attempt.getFinishedAt(), attempt.getError());
        }
    }
    public record EventView(UUID id, UUID jobId, JobType jobType, EventType type, String message, Instant createdAt) {
        public static EventView of(JobEvent event) {
            return new EventView(event.getId(), event.getJob().getId(), event.getJob().getType(), event.getType(),
                event.getMessage(), event.getCreatedAt());
        }
    }
    public record Stats(long total, Map<JobStatus, Long> byStatus, Map<JobPriority, Long> byPriority,
                        double successRate, List<EventView> recentActivity) {}
}
