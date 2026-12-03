package io.taskflow.repository;

import io.taskflow.entity.JobAttempt;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.UUID;

public interface JobAttemptRepository extends JpaRepository<JobAttempt, UUID> {
    List<JobAttempt> findByJob_IdOrderByNumberAsc(UUID jobId);
}
