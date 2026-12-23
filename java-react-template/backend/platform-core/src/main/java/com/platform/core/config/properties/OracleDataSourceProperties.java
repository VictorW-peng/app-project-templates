package com.platform.core.config.properties;

import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.util.Assert;

/** Oracle 连接配置；仅在开关启用、创建连接池时校验必填值。 */
@ConfigurationProperties("spring.datasource.druid.oracle")
public record OracleDataSourceProperties(String url, String username, String password,
        int initialSize, int minIdle, int maxActive, long maxWait, int connectTimeout, int socketTimeout)
{
    public void validate()
    {
        Assert.isTrue(url != null && url.startsWith("jdbc:oracle:thin:@"),
                "ORACLE_DATABASE_URL must be a JDBC Thin URL without embedded credentials");
        Assert.hasText(username, "ORACLE_DATABASE_USERNAME is required when Oracle is enabled");
        Assert.hasText(password, "ORACLE_DATABASE_PASSWORD is required when Oracle is enabled");
        Assert.isTrue(maxActive > 0 && initialSize >= 0 && minIdle >= 0
                && initialSize <= maxActive && minIdle <= maxActive, "Invalid Oracle connection pool sizes");
        Assert.isTrue(maxWait > 0 && connectTimeout > 0 && socketTimeout > 0,
                "Oracle connection timeouts must be positive milliseconds");
    }

    @Override
    public String toString()
    {
        return "OracleDataSourceProperties[credentials=REDACTED]";
    }
}
