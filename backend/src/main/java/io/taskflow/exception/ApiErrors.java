package io.taskflow.exception;

import io.taskflow.exception.ApiException.ErrorBody;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.*;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.HttpRequestMethodNotSupportedException;
import org.springframework.web.bind.MissingRequestValueException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.resource.NoResourceFoundException;
import java.util.LinkedHashMap;
import java.util.Map;

@RestControllerAdvice
public class ApiErrors {
    private static final Logger LOG = LoggerFactory.getLogger(ApiErrors.class);

    @ExceptionHandler(ApiException.class)
    ResponseEntity<ErrorBody> known(ApiException error) { return ResponseEntity.status(error.status()).body(error.body()); }

    @ExceptionHandler(MethodArgumentNotValidException.class)
    ResponseEntity<ErrorBody> beanValidation(MethodArgumentNotValidException error) {
        Map<String, String> fields = new LinkedHashMap<>();
        error.getBindingResult().getFieldErrors().forEach(field -> fields.putIfAbsent(field.getField(), field.getDefaultMessage()));
        return ResponseEntity.badRequest().body(new ErrorBody("VALIDATION_ERROR", "Check the highlighted fields and try again.", fields));
    }

    @ExceptionHandler(HandlerMethodValidationException.class)
    ResponseEntity<ErrorBody> methodValidation(HandlerMethodValidationException error) {
        Map<String, String> fields = new LinkedHashMap<>();
        error.getParameterValidationResults().forEach(item -> {
            String name = item.getMethodParameter().getParameterName();
            if (name != null && !item.getResolvableErrors().isEmpty()) {
                fields.put(name, item.getResolvableErrors().getFirst().getDefaultMessage());
            }
        });
        return ResponseEntity.badRequest().body(new ErrorBody("VALIDATION_ERROR", "One or more request parameters are invalid.", fields));
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    ResponseEntity<ErrorBody> wrongType(MethodArgumentTypeMismatchException error) {
        return known(ApiException.field(error.getName(), "Invalid value for " + error.getName() + "."));
    }

    @ExceptionHandler({HttpMessageNotReadableException.class, MissingRequestValueException.class})
    ResponseEntity<ErrorBody> malformed() { return simple(HttpStatus.BAD_REQUEST, "BAD_REQUEST", "The request is missing a value or contains invalid JSON or enum values."); }

    @ExceptionHandler(NoResourceFoundException.class)
    ResponseEntity<ErrorBody> missing() { return simple(HttpStatus.NOT_FOUND, "NOT_FOUND", "Endpoint not found."); }

    @ExceptionHandler(HttpRequestMethodNotSupportedException.class)
    ResponseEntity<ErrorBody> method() { return simple(HttpStatus.METHOD_NOT_ALLOWED, "METHOD_NOT_ALLOWED", "Method not allowed."); }

    @ExceptionHandler(HttpMediaTypeNotSupportedException.class)
    ResponseEntity<ErrorBody> media() { return simple(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "UNSUPPORTED_MEDIA_TYPE", "Use application/json for the request body."); }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ErrorBody> unexpected(Exception error) {
        // Exception types are safe to log; database errors can contain payloads or account data.
        LOG.error("Unhandled request error: {}", error.getClass().getName());
        return simple(HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR", "Something went wrong. Please try again.");
    }

    private ResponseEntity<ErrorBody> simple(HttpStatus status, String code, String message) {
        return ResponseEntity.status(status).body(new ErrorBody(code, message, Map.of()));
    }
}
