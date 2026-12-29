package com.example.service.api;

import jakarta.servlet.http.HttpServletResponse;
import org.springframework.core.env.Environment;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
public class HealthController {
    private final Environment environment;

    public HealthController(Environment environment) {
        this.environment = environment;
    }

    public record HealthResponse(String status) { }

    @GetMapping("/health")
    public HealthResponse health(HttpServletResponse response) {
        String env = environment.getActiveProfiles()[0];
        if ("local".equals(env) || "test".equals(env)) {
            response.setHeader("X-App-Project", environment.getProperty("PROJECT_ID", "java-service-template"));
            response.setHeader("X-App-Env", env);
            response.setHeader("X-App-Service", "java-service");
        }
        return new HealthResponse("UP");
    }
}
