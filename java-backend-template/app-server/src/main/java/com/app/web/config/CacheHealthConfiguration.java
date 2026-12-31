package com.app.web.config;

import javax.sql.DataSource;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.boot.health.contributor.Health;
import org.springframework.boot.health.contributor.HealthIndicator;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import com.app.common.core.cache.CacheService;

@Configuration(proxyBeanMethods = false)
public class CacheHealthConfiguration
{
    @Bean
    public HealthIndicator enrollmentHealthIndicator(@Qualifier("masterDataSource") DataSource dataSource)
    {
        // 启动时已核验数据库归属和首管，探针只验证主库池连接。
        return () -> {
            try (var connection = dataSource.getConnection())
            {
                return connection.isValid(2) ? Health.up().build() : Health.down().build();
            }
            catch (Exception unavailable)
            {
                return Health.down().build();
            }
        };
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
