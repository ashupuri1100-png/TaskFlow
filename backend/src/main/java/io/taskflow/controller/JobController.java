package io.taskflow.controller;

import io.taskflow.dto.JobDtos.*;
import io.taskflow.enums.*;
import io.taskflow.service.JobService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.net.URI;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/jobs")
@SecurityRequirement(name = "bearerAuth")
public class JobController {
    private final JobService jobs;
    public JobController(JobService jobs) { this.jobs = jobs; }

    @Operation(summary = "Submit a job without waiting for execution")
    @ApiResponse(responseCode = "201", description = "Job queued")
    @ApiResponse(responseCode = "200", description = "Existing job returned for this idempotency key")
    @PostMapping
    ResponseEntity<JobView> create(@Parameter(hidden = true) @AuthenticationPrincipal Jwt jwt, @Valid @RequestBody Submit request,
                                   @RequestHeader(value = "Idempotency-Key", required = false) String key) {
        var submitted = jobs.submit(owner(jwt), request, key);
        return submitted.created() ? ResponseEntity.created(URI.create("/api/jobs/" + submitted.job().id())).body(submitted.job())
            : ResponseEntity.ok().header("Idempotency-Replayed", "true").body(submitted.job());
    }
    @GetMapping
    PageView<JobView> list(@Parameter(hidden = true) @AuthenticationPrincipal Jwt jwt,
                          @RequestParam(defaultValue = "0") @Min(0) @Max(1000000) int page,
                          @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size,
                          @RequestParam(required = false) JobStatus status, @RequestParam(required = false) JobPriority priority,
                          @RequestParam(required = false) @Size(max = 100) String q) {
        return jobs.list(owner(jwt), page, size, status, priority, q);
    }
    @GetMapping("/{id}")
    JobView get(@Parameter(hidden = true) @AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) { return jobs.get(owner(jwt), id); }
    @PostMapping("/{id}/cancel")
    JobView cancel(@Parameter(hidden = true) @AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) { return jobs.cancel(owner(jwt), id); }
    @PostMapping("/{id}/retry")
    JobView retry(@Parameter(hidden = true) @AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) { return jobs.retry(owner(jwt), id); }
    @GetMapping("/{id}/attempts")
    List<AttemptView> attempts(@Parameter(hidden = true) @AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) { return jobs.attempts(owner(jwt), id); }
    @GetMapping("/{id}/events")
    List<EventView> events(@Parameter(hidden = true) @AuthenticationPrincipal Jwt jwt, @PathVariable UUID id) { return jobs.events(owner(jwt), id); }
    private static UUID owner(Jwt token) { return UUID.fromString(token.getSubject()); }
}
