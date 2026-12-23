package com.platform.core.config;

import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import com.alibaba.druid.filter.stat.StatFilter;
import com.alibaba.druid.pool.DruidDataSource;
import com.alibaba.druid.wall.WallConfig;
import com.alibaba.druid.wall.WallFilter;
import com.platform.core.config.properties.OracleDataSourceProperties;

/** Oracle 扩展库连接池配置，与 PostgreSQL 自动装配的 Filter 隔离。 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(OracleDataSourceProperties.class)
public class OracleDataSourceConfig
{
    @Bean(destroyMethod = "close")
    @ConditionalOnProperty(prefix = "spring.datasource.druid.oracle", name = "enabled", havingValue = "true")
    public DruidDataSource oracleDataSource(OracleDataSourceProperties properties,
            @Value("${spring.datasource.druid.filter.stat.slow-sql-millis:1000}") long slowSqlMillis)
    {
        properties.validate();
        // 不使用共享 PostgreSQL Filter 的自动装配 Wrapper；每个 Oracle 池独立拥有 Filter。
        DruidDataSource dataSource = new DruidDataSource();
        dataSource.setName("oracle");
        dataSource.setDriverClassName("oracle.jdbc.OracleDriver");
        dataSource.setDbType("oracle");
        dataSource.setUrl(properties.url());
        dataSource.setUsername(properties.username());
        dataSource.setPassword(properties.password());
        dataSource.setInitialSize(properties.initialSize());
        dataSource.setMinIdle(properties.minIdle());
        dataSource.setMaxActive(properties.maxActive());
        dataSource.setMaxWait(properties.maxWait());
        dataSource.setConnectTimeout(properties.connectTimeout());
        dataSource.setSocketTimeout(properties.socketTimeout());
        dataSource.setValidationQuery("SELECT 1 FROM DUAL");
        dataSource.setTestWhileIdle(true);
        dataSource.setTestOnBorrow(false);
        dataSource.setTestOnReturn(false);
        dataSource.setTimeBetweenEvictionRunsMillis(60000);

        StatFilter statFilter = new StatFilter();
        statFilter.setDbType("oracle");
        statFilter.setSlowSqlMillis(slowSqlMillis);
        statFilter.setLogSlowSql(true);
        statFilter.setMergeSql(false);
        WallConfig wallConfig = new WallConfig();
        wallConfig.setMultiStatementAllow(false);
        WallFilter wallFilter = new WallFilter();
        wallFilter.setDbType("oracle");
        wallFilter.setConfig(wallConfig);
        dataSource.setProxyFilters(List.of(statFilter, wallFilter));
        return dataSource;
    }

}
