package io.taskflow.repository;

import io.taskflow.entity.Job;
import io.taskflow.enums.*;
import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.*;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface JobRepository extends JpaRepository<Job, UUID>, JpaSpecificationExecutor<Job> {
    Optional<Job> findByIdAndUser_Id(UUID id, UUID userId);
    Optional<Job> findByUser_IdAndIdempotencyKey(UUID userId, String idempotencyKey);

    @Modifying
    @Query(value = """
        INSERT INTO jobs (id, user_id, type, status, priority, payload, max_attempts, idempotency_key,
                          created_at, updated_at, available_at)
        VALUES (:id, :owner, :type, 'PENDING', :priority, CAST(:payload AS jsonb), :maxAttempts, :key, :now, :now, :now)
        ON CONFLICT (user_id, idempotency_key) DO NOTHING
        """, nativeQuery = true)
    int insert(UUID id, UUID owner, String type, String priority, String payload, int maxAttempts, String key, Instant now);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select j from Job j where j.id = :id and j.user.id = :owner")
    Optional<Job> lockOwned(UUID id, UUID owner);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select j from Job j where j.id = :id")
    Optional<Job> lockById(UUID id);

    @Query(value = """
        SELECT * FROM jobs
        WHERE status IN ('PENDING', 'RETRY_WAIT') AND available_at <= CURRENT_TIMESTAMP
          AND cycle_attempts < max_attempts
        ORDER BY (CASE priority WHEN 'CRITICAL' THEN 3 WHEN 'HIGH' THEN 2 WHEN 'MEDIUM' THEN 1 ELSE 0 END
          + FLOOR(EXTRACT(EPOCH FROM (CURRENT_TIMESTAMP - available_at)) / :ageSeconds)) DESC,
          available_at, id
        LIMIT 1 FOR UPDATE SKIP LOCKED
        """, nativeQuery = true)
    Optional<Job> lockNext(int ageSeconds);

    @Query(value = """
        SELECT * FROM jobs WHERE status = 'RUNNING' AND lease_until <= CURRENT_TIMESTAMP
        ORDER BY lease_until, id LIMIT 32 FOR UPDATE SKIP LOCKED
        """, nativeQuery = true)
    List<Job> lockExpired();

    interface Group { JobStatus getStatus(); JobPriority getPriority(); long getQuantity(); }
    @Query("select j.status as status, j.priority as priority, count(j) as quantity from Job j where j.user.id = :owner group by j.status, j.priority")
    List<Group> groups(UUID owner);
}
