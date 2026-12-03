package io.taskflow.repository;

import io.taskflow.entity.JobEvent;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.*;
import java.util.List;
import java.util.UUID;

public interface JobEventRepository extends JpaRepository<JobEvent, UUID> {
    @EntityGraph(attributePaths = "job")
    List<JobEvent> findByJob_IdOrderByCreatedAtAscIdAsc(UUID jobId);

    @Query("select e from JobEvent e join fetch e.job j where j.user.id = :owner order by e.createdAt desc, e.id desc")
    List<JobEvent> recent(UUID owner, Pageable pageable);
}
