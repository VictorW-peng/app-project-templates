package com.app.web.config;

import org.springframework.boot.health.contributor.Health;
import org.springframework.boot.health.contributor.HealthIndicator;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import com.app.common.core.cache.CacheService;

@Configuration(proxyBeanMethods = false)
public class CacheHealthConfiguration
{
    @Bean
    public HealthIndicator enrollmentHealthIndicator()
    {
        return () -> com.app.startup.StartupCommand.healthy() ? Health.up().build() : Health.down().build();
    }

    @Bean
    public HealthIndicator cacheHealthIndicator(CacheService cacheService)
    {
        return () -> {
            try
            {
                cacheService.checkHealth();
                return Health.up().build();
            }
            catch (Exception exception)
            {
                // Do not expose SQL, keys, connection details or credentials through probes.
                return Health.down().build();
            }
        };
    }
}
