package io.taskflow;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import io.taskflow.dto.AuthDtos.Register;
import io.taskflow.dto.JobDtos.Submit;
import io.taskflow.enums.*;
import io.taskflow.service.*;
import io.taskflow.worker.*;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.oauth2.jwt.*;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.containers.PostgreSQLContainer;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import java.util.stream.IntStream;
import static org.assertj.core.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties = {"taskflow.worker.enabled=false", "taskflow.worker.base-backoff=PT1S"})
@AutoConfigureMockMvc
class TaskFlowIntegrationTest {
    private static PostgreSQLContainer<?> postgres;
    static {
        if (System.getenv("TEST_DATABASE_URL") == null) {
            postgres = new PostgreSQLContainer<>("postgres:16-alpine").withDatabaseName("taskflow_test")
                .withUsername("taskflow_test").withPassword(UUID.randomUUID().toString());
            postgres.start();
        }
    }
    @DynamicPropertySource static void database(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> postgres == null ? System.getenv("TEST_DATABASE_URL") : postgres.getJdbcUrl());
        registry.add("spring.datasource.username", () -> postgres == null ? System.getenv("TEST_DATABASE_USER") : postgres.getUsername());
        registry.add("spring.datasource.password", () -> postgres == null ? System.getenv("TEST_DATABASE_PASSWORD") : postgres.getPassword());
        String key = UUID.randomUUID() + UUID.randomUUID().toString();
        registry.add("taskflow.jwt.secret", () -> key);
    }
    @AfterAll static void close() { if (postgres != null) postgres.stop(); }
    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired JdbcTemplate jdbc;
    @Autowired AuthService auth;
    @Autowired JobService jobs;
    @Autowired QueueTransactions queue;
    @Autowired JobProcessor processor;
    @Autowired JwtEncoder jwtEncoder;

    private UUID owner;
    private String token;
    private String email;
    private String password;

    @BeforeEach void account() throws Exception {
        jdbc.execute("TRUNCATE users CASCADE");
        email = "operator@example.test";
        password = UUID.randomUUID().toString();
        var response = mvc.perform(body(post("/api/auth/register"), Map.of("name", "Test Operator", "email", email, "password", password)))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.user.password").doesNotExist()).andReturn();
        JsonNode session = json.readTree(response.getResponse().getContentAsString());
        owner = UUID.fromString(session.path("user").path("id").asText());
        token = session.path("accessToken").asText();
    }

    @Test void loginHashDuplicateUnauthorizedAndExpiredToken() throws Exception {
        String hash = jdbc.queryForObject("SELECT password_hash FROM users WHERE id = ?", String.class, owner);
        assertThat(hash).startsWith("$2").isNotEqualTo(password);
        mvc.perform(body(post("/api/auth/login"), Map.of("email", email.toUpperCase(Locale.ROOT), "password", password)))
            .andExpect(status().isOk()).andExpect(jsonPath("$.user.id").value(owner.toString()));
        mvc.perform(body(post("/api/auth/login"), Map.of("email", email, "password", "incorrect"))).andExpect(status().isUnauthorized());
        mvc.perform(body(post("/api/auth/register"), Map.of("email", email, "password", password, "name", "Duplicate")))
            .andExpect(status().isConflict());
        mvc.perform(get("/api/jobs")).andExpect(status().isUnauthorized()).andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
        String expired = jwtEncoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(),
            JwtClaimsSet.builder().issuer("taskflow").audience(List.of("taskflow-api")).subject(owner.toString())
                .issuedAt(Instant.now().minusSeconds(600)).expiresAt(Instant.now().minusSeconds(30)).build())).getTokenValue();
        mvc.perform(get("/api/jobs").header("Authorization", "Bearer " + expired)).andExpect(status().isUnauthorized());
        mvc.perform(get("/actuator/health")).andExpect(status().isOk());
        mvc.perform(get("/v3/api-docs")).andExpect(status().isOk()).andExpect(jsonPath("$.paths['/api/jobs']").exists());
    }

    @Test void submissionReplayFilteringAndPagination() throws Exception {
        var r = mvc.perform(body(authorized(post("/api/jobs")).header("Idempotency-Key", "report-1"),
            Map.of("type", "REPORT", "priority", "HIGH", "payload", Map.of("title", "Quarterly"))))
            .andExpect(status().isCreated()).andExpect(jsonPath("$.status").value("PENDING")).andReturn();
        String id = json.readTree(r.getResponse().getContentAsString()).get("id").asText();
        mvc.perform(body(authorized(post("/api/jobs")).header("Idempotency-Key", "report-1"), Map.of("type", "EMAIL", "payload", Map.of())))
            .andExpect(status().isOk()).andExpect(header().string("Idempotency-Replayed", "true")).andExpect(jsonPath("$.id").value(id));
        mvc.perform(body(authorized(post("/api/jobs")), Map.of("type", "REPORT", "payload", List.of(1))))
            .andExpect(status().isBadRequest()).andExpect(jsonPath("$.fieldErrors.payload").exists());
        mvc.perform(authorized(get("/api/jobs?q=rep&status=PENDING&priority=HIGH&size=1")))
            .andExpect(status().isOk()).andExpect(jsonPath("$.items[0].id").value(id)).andExpect(jsonPath("$.totalElements").value(1));
        mvc.perform(authorized(get("/api/jobs?size=101"))).andExpect(status().isBadRequest());
        mvc.perform(authorized(get("/api/dashboard/stats")))
            .andExpect(status().isOk()).andExpect(jsonPath("$.byPriority.HIGH").value(1));
    }

    @Test void onlyOwnerCanReadHistoryCancelOrRetry() throws Exception {
        UUID foreign = auth.register(new Register("Other owner", "other@example.test", UUID.randomUUID().toString())).user().id();
        UUID hidden = jobs.submit(foreign, submission(JobPriority.LOW, "success", 3), "shared").job().id();
        UUID mine = jobs.submit(owner, submission(JobPriority.LOW, "success", 3), "shared").job().id();
        assertThat(mine).isNotEqualTo(hidden);
        for (String suffix : List.of("", "/attempts", "/events"))
            mvc.perform(authorized(get("/api/jobs/" + hidden + suffix))).andExpect(status().isNotFound());
        for (String suffix : List.of("/cancel", "/retry"))
            mvc.perform(authorized(post("/api/jobs/" + hidden + suffix))).andExpect(status().isNotFound());
        mvc.perform(authorized(post("/api/jobs/" + mine + "/cancel"))).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CANCELLED"));
        mvc.perform(authorized(post("/api/jobs/" + mine + "/retry"))).andExpect(status().isConflict());
        mvc.perform(authorized(get("/api/jobs"))).andExpect(jsonPath("$.totalElements").value(1));
    }

    @Test void actualProcessorCompletesAndComputesStatistics() {
        UUID id = jobs.submit(owner, new Submit(JobType.DATA_PROCESSING, JsonNodeFactory.instance.objectNode()
            .put("durationMs", 0).set("values", JsonNodeFactory.instance.arrayNode().add(2).add(5)), JobPriority.HIGH, 3, null), null).job().id();
        assertThat(processor.processNext()).isTrue();
        var job = jobs.get(owner, id);
        assertThat(job.status()).isEqualTo(JobStatus.COMPLETED);
        assertThat(job.result().path("sum").asInt()).isEqualTo(7);
        assertThat(jobs.attempts(owner, id)).singleElement().satisfies(a -> assertThat(a.status()).isEqualTo(AttemptStatus.SUCCEEDED));
        assertThat(jobs.events(owner, id)).extracting(e -> e.type()).contains(EventType.SUBMITTED, EventType.CLAIMED, EventType.COMPLETED);
        assertThat(jobs.stats(owner).successRate()).isEqualTo(100);
    }

    @Test void retriesBackOffThenDeadLetterAndManualRetryKeepsHistory() {
        UUID id = jobs.submit(owner, submission(JobPriority.MEDIUM, "retryable", 2), null).job().id();
        assertThat(processor.processNext()).isTrue();
        var waiting = jobs.get(owner, id);
        assertThat(waiting.status()).isEqualTo(JobStatus.RETRY_WAIT);
        assertThat(waiting.availableAt()).isAfter(waiting.updatedAt());
        assertThat(queue.claim()).isEmpty();
        jdbc.update("UPDATE jobs SET available_at = CURRENT_TIMESTAMP - INTERVAL '1 second' WHERE id = ?", id);
        assertThat(processor.processNext()).isTrue();
        assertThat(jobs.get(owner, id).status()).isEqualTo(JobStatus.DEAD_LETTER);
        assertThat(jobs.get(owner, id).lastError()).contains("transient");
        var reopened = jobs.retry(owner, id);
        assertThat(reopened.status()).isEqualTo(JobStatus.PENDING);
        assertThat(reopened.cycleAttempts()).isZero();
        assertThat(processor.processNext()).isTrue();
        assertThat(jobs.attempts(owner, id)).extracting(a -> a.number()).containsExactly(1, 2, 3);
    }

    @Test void permanentFailureAndExpiredLeaseAreFenced() {
        UUID permanent = jobs.submit(owner, submission(JobPriority.HIGH, "permanent", 3), null).job().id();
        assertThat(processor.processNext()).isTrue();
        assertThat(jobs.get(owner, permanent).status()).isEqualTo(JobStatus.FAILED);
        UUID id = jobs.submit(owner, submission(JobPriority.HIGH, "success", 2), null).job().id();
        var stale = queue.claim().orElseThrow();
        jdbc.update("UPDATE jobs SET lease_until = CURRENT_TIMESTAMP - INTERVAL '1 second' WHERE id = ?", id);
        assertThat(queue.reapExpired()).isEqualTo(1);
        assertThat(jobs.attempts(owner, id).getFirst().status()).isEqualTo(AttemptStatus.ABANDONED);
        assertThat(queue.resolve(stale, QueueTransactions.Outcome.succeeded(JsonNodeFactory.instance.objectNode()))).isFalse();
        assertThat(jobs.get(owner, id).status()).isEqualTo(JobStatus.RETRY_WAIT);
    }

    @Test void simultaneousSubmitAndClaimsAreUniqueAndPriorityAges() throws Exception {
        try (var pool = Executors.newFixedThreadPool(8)) {
            var submits = IntStream.range(0, 8).<Callable<UUID>>mapToObj(i -> () -> jobs.submit(owner,
                submission(JobPriority.LOW, "success", 3), "concurrent").job().id()).toList();
            var submissionFutures = pool.invokeAll(submits);
            UUID low = submissionFutures.getFirst().get();
            for (var future : submissionFutures) assertThat(future.get()).isEqualTo(low);
            UUID critical = jobs.submit(owner, submission(JobPriority.CRITICAL, "success", 3), null).job().id();
            assertThat(queue.claim().orElseThrow().jobId()).isEqualTo(critical);
            UUID newerCritical = jobs.submit(owner, submission(JobPriority.CRITICAL, "success", 3), null).job().id();
            jdbc.update("UPDATE jobs SET available_at = CURRENT_TIMESTAMP - INTERVAL '5 minutes' WHERE id = ?", low);
            assertThat(queue.claim().orElseThrow().jobId()).isEqualTo(low);
            var claims = IntStream.range(0, 8).<Callable<Optional<QueueTransactions.Claim>>>mapToObj(i -> queue::claim).toList();
            var winners = new ArrayList<UUID>();
            for (var future : pool.invokeAll(claims)) future.get().ifPresent(c -> winners.add(c.jobId()));
            assertThat(winners).containsExactly(newerCritical);
            assertThat(jobs.attempts(owner, newerCritical)).hasSize(1);
        }
    }

    private Submit submission(JobPriority priority, String scenario, int max) {
        return new Submit(JobType.REPORT, JsonNodeFactory.instance.objectNode().put("durationMs", 0).put("scenario", scenario), priority, max, null);
    }
    private MockHttpServletRequestBuilder authorized(MockHttpServletRequestBuilder request) { return request.header("Authorization", "Bearer " + token); }
    private MockHttpServletRequestBuilder body(MockHttpServletRequestBuilder request, Object payload) throws Exception {
        return request.contentType("application/json").content(json.writeValueAsString(payload));
    }
}
