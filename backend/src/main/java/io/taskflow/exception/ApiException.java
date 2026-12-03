package io.taskflow.exception;

import org.springframework.http.HttpStatus;
import java.util.Map;

public class ApiException extends RuntimeException {
    private final HttpStatus status;
    private final String code;
    private final Map<String, String> fieldErrors;

    public ApiException(HttpStatus status, String code, String message) { this(status, code, message, Map.of()); }
    private ApiException(HttpStatus status, String code, String message, Map<String, String> fieldErrors) {
        super(message);
        this.status = status;
        this.code = code;
        this.fieldErrors = fieldErrors;
    }
    public HttpStatus status() { return status; }
    public ErrorBody body() { return new ErrorBody(code, getMessage(), fieldErrors); }
    public record ErrorBody(String code, String message, Map<String, String> fieldErrors) {}

    public static ApiException field(String name, String message) {
        return new ApiException(HttpStatus.BAD_REQUEST, "VALIDATION_ERROR", message, Map.of(name, message));
    }
    public static ApiException conflict(String message) { return new ApiException(HttpStatus.CONFLICT, "CONFLICT", message); }
    public static ApiException missingJob() { return new ApiException(HttpStatus.NOT_FOUND, "NOT_FOUND", "Job not found."); }
    public static ApiException unauthenticated(String message) { return new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", message); }
}
