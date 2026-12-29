package com.app.startup;

import java.io.IOException;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
final class ReadinessHeaders extends OncePerRequestFilter
{
    @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
            FilterChain chain) throws ServletException, IOException
    {
        String env = StartupEnvironment.get("APP_ENV");
        if (("local".equals(env) || "test".equals(env)) && "/api/actuator/health/readiness".equals(request.getRequestURI()))
        {
            response.setHeader("X-App-Project", StartupEnvironment.get("PROJECT_ID"));
            response.setHeader("X-App-Env", env);
            response.setHeader("X-App-Service", "java-backend");
        }
        chain.doFilter(request, response);
    }
}
