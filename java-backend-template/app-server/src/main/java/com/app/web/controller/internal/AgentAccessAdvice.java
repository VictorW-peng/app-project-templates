package com.app.web.controller.internal;

import java.util.Map;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.HttpMediaTypeNotSupportedException;
import org.springframework.web.bind.annotation.*;
import com.app.business.example.controller.InternalToolingController;
import com.app.common.core.service.AgentFailure;

@Order(Ordered.HIGHEST_PRECEDENCE)
@RestControllerAdvice(assignableTypes = {AgentAccessController.class, InternalToolingController.class})
public class AgentAccessAdvice
{
    @ExceptionHandler(Exception.class)
    public ResponseEntity<?> failure(Exception error)
    {
        AgentFailure result = error instanceof AgentFailure failure ? failure
                : error instanceof HttpMessageNotReadableException || error instanceof HttpMediaTypeNotSupportedException
                ? AgentFailure.invalid() : AgentFailure.unavailable();
        return ResponseEntity.status(result.status).body(Map.of("error", Map.of("code", result.getMessage())));
    }
}
