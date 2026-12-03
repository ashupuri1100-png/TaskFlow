package io.taskflow.service;

import io.taskflow.config.WorkerProperties;
import io.taskflow.dto.JobDtos.*;
import io.taskflow.entity.Job;
import io.taskflow.entity.JobEvent;
import io.taskflow.enums.*;
import io.taskflow.exception.ApiException;
import io.taskflow.repository.*;
import jakarta.persistence.criteria.Predicate;
import org.springframework.data.domain.*;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;

@Service
@Transactional(readOnly = true)
public class JobService {
    private static final Sort NEWEST = Sort.by(Sort.Order.desc("createdAt"), Sort.Order.desc("id"));
    private final JobRepository jobs;
    private final JobAttemptRepository attempts;
    private final JobEventRepository events;
    private final WorkerProperties config;

    public JobService(JobRepository jobs, JobAttemptRepository attempts, JobEventRepository events, WorkerProperties config) {
        this.jobs = jobs;
        this.attempts = attempts;
        this.events = events;
        this.config = config;
    }

    public record Submission(JobView job, boolean created) {}

    @Transactional
    public Submission submit(UUID owner, Submit input, String headerKey) {
        String payload = input.payload().toString();
        if (!input.payload().isObject() || payload.getBytes(StandardCharsets.UTF_8).length > 32_768 || payload.contains("\\u0000")) {
            throw ApiException.field("payload", "Enter a JSON object no larger than 32 KiB without null characters.");
        }
        String fromBody = normalizeKey(input.idempotencyKey());
        String fromHeader = normalizeKey(headerKey);
        if (fromBody != null && fromHeader != null && !fromBody.equals(fromHeader)) {
            throw ApiException.field("idempotencyKey", "Header and body keys must match when both are supplied.");
        }
        String key = fromHeader != null ? fromHeader : fromBody;
        int maxAttempts = input.maxAttempts() != null ? input.maxAttempts() : config.defaultAttempts();
        JobPriority priority = input.priority() != null ? input.priority() : JobPriority.MEDIUM;
        UUID id = UUID.randomUUID();
        Instant now = Instant.now();
        if (jobs.insert(id, owner, input.type().name(), priority.name(), payload, maxAttempts, key, now) == 0) {
            // A separate READ COMMITTED statement sees the row committed by the competing request.
            return new Submission(JobView.of(jobs.findByUser_IdAndIdempotencyKey(owner, key).orElseThrow()), false);
        }
        Job job = jobs.findById(id).orElseThrow();
        record(job, EventType.SUBMITTED, "Job added to the queue.", now);
        return new Submission(JobView.of(job), true);
    }

    public JobView get(UUID owner, UUID id) { return JobView.of(owned(owner, id)); }

    public PageView<JobView> list(UUID owner, int page, int size, JobStatus status, JobPriority priority, String query) {
        String needle = query == null ? "" : query.strip().toUpperCase(Locale.ROOT).replace(' ', '_').replace('-', '_');
        List<JobType> types = Arrays.stream(JobType.values()).filter(t -> t.name().contains(needle)).toList();
        Specification<Job> spec = (root, ignored, cb) -> {
            var conditions = new ArrayList<Predicate>();
            conditions.add(cb.equal(root.get("user").get("id"), owner));
            if (status != null) conditions.add(cb.equal(root.get("status"), status));
            if (priority != null) conditions.add(cb.equal(root.get("priority"), priority));
            if (!needle.isEmpty()) conditions.add(types.isEmpty() ? cb.disjunction() : root.get("type").in(types));
            return cb.and(conditions.toArray(Predicate[]::new));
        };
        Page<JobView> result = jobs.findAll(spec, PageRequest.of(page, size, NEWEST)).map(JobView::of);
        return new PageView<>(result.getContent(), page, size, result.getTotalElements(), result.getTotalPages());
    }

    @Transactional
    public JobView cancel(UUID owner, UUID id) {
        Job job = jobs.lockOwned(id, owner).orElseThrow(ApiException::missingJob);
        if (job.getStatus() != JobStatus.PENDING && job.getStatus() != JobStatus.RETRY_WAIT) {
            throw ApiException.conflict("Only pending jobs and jobs waiting to retry can be cancelled.");
        }
        Instant now = Instant.now();
        job.finish(JobStatus.CANCELLED, job.getLastError(), now);
        record(job, EventType.CANCELLED, "Job cancelled by its owner.", now);
        return JobView.of(job);
    }

    @Transactional
    public JobView retry(UUID owner, UUID id) {
        Job job = jobs.lockOwned(id, owner).orElseThrow(ApiException::missingJob);
        if (job.getStatus() != JobStatus.FAILED && job.getStatus() != JobStatus.DEAD_LETTER) {
            throw ApiException.conflict("Only failed or dead-lettered jobs can be retried manually.");
        }
        Instant now = Instant.now();
        job.manualRetry(now);
        record(job, EventType.MANUAL_RETRY, "Job requeued with a fresh retry budget.", now);
        return JobView.of(job);
    }

    public List<AttemptView> attempts(UUID owner, UUID id) {
        owned(owner, id);
        return attempts.findByJob_IdOrderByNumberAsc(id).stream().map(AttemptView::of).toList();
    }

    public List<EventView> events(UUID owner, UUID id) {
        owned(owner, id);
        return events.findByJob_IdOrderByCreatedAtAscIdAsc(id).stream().map(EventView::of).toList();
    }

    public Stats stats(UUID owner) {
        var byStatus = new EnumMap<JobStatus, Long>(JobStatus.class);
        var byPriority = new EnumMap<JobPriority, Long>(JobPriority.class);
        for (JobStatus status : JobStatus.values()) byStatus.put(status, 0L);
        for (JobPriority priority : JobPriority.values()) byPriority.put(priority, 0L);
        long total = 0;
        for (JobRepository.Group group : jobs.groups(owner)) {
            byStatus.merge(group.getStatus(), group.getQuantity(), Long::sum);
            byPriority.merge(group.getPriority(), group.getQuantity(), Long::sum);
            total += group.getQuantity();
        }
        long completed = byStatus.get(JobStatus.COMPLETED);
        long resolved = completed + byStatus.get(JobStatus.FAILED) + byStatus.get(JobStatus.DEAD_LETTER);
        double success = resolved == 0 ? 0 : Math.round(1000.0 * completed / resolved) / 10.0;
        var activity = events.recent(owner, PageRequest.of(0, 8)).stream().map(EventView::of).toList();
        return new Stats(total, byStatus, byPriority, success, activity);
    }

    public List<JobView> recent(UUID owner, int limit) { return list(owner, 0, limit, null, null, null).items(); }

    private Job owned(UUID owner, UUID id) { return jobs.findByIdAndUser_Id(id, owner).orElseThrow(ApiException::missingJob); }
    private void record(Job job, EventType type, String message, Instant now) { events.save(new JobEvent(job, type, message, now)); }
    private static String normalizeKey(String key) {
        if (key == null || key.isBlank()) return null;
        String result = key.strip();
        if (!result.matches("[!-~]{1,128}")) {
            throw ApiException.field("idempotencyKey", "Use up to 128 printable ASCII characters without spaces.");
        }
        return result;
    }
}
