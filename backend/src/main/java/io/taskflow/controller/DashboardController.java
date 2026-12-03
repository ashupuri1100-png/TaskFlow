package io.taskflow.controller;

import io.taskflow.dto.JobDtos.*;
import io.taskflow.service.JobService;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.security.SecurityRequirement;
import jakarta.validation.constraints.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/dashboard")
@SecurityRequirement(name = "bearerAuth")
public class DashboardController {
    private final JobService jobs;
    public DashboardController(JobService jobs) { this.jobs = jobs; }
    @GetMapping("/stats")
    Stats stats(@Parameter(hidden = true) @AuthenticationPrincipal Jwt jwt) { return jobs.stats(UUID.fromString(jwt.getSubject())); }
    @GetMapping("/recent-jobs")
    List<JobView> recent(@Parameter(hidden = true) @AuthenticationPrincipal Jwt jwt, @RequestParam(defaultValue = "5") @Min(1) @Max(25) int limit) {
        return jobs.recent(UUID.fromString(jwt.getSubject()), limit);
    }
}
