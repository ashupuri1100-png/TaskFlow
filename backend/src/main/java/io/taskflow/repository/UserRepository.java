package io.taskflow.repository;

import io.taskflow.entity.User;
import org.springframework.data.jpa.repository.*;
import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

public interface UserRepository extends JpaRepository<User, UUID> {
    Optional<User> findByEmail(String email);

    @Modifying
    @Query(value = """
        INSERT INTO users (id, name, email, password_hash, created_at)
        VALUES (:id, :name, :email, :hash, :now) ON CONFLICT (email) DO NOTHING
        """, nativeQuery = true)
    int insert(UUID id, String name, String email, String hash, Instant now);
}
