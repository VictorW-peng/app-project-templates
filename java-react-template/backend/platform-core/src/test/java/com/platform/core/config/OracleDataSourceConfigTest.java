package com.platform.core.config;

import static org.assertj.core.api.Assertions.assertThat;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import com.alibaba.druid.pool.DruidDataSource;
import com.alibaba.druid.filter.stat.StatFilter;
import com.alibaba.druid.wall.WallFilter;

class OracleDataSourceConfigTest
{
    private final ApplicationContextRunner runner = new ApplicationContextRunner()
            .withUserConfiguration(OracleDataSourceConfig.class)
            .withPropertyValues(
                    "spring.datasource.druid.oracle.initial-size=0",
                    "spring.datasource.druid.oracle.min-idle=0",
                    "spring.datasource.druid.oracle.max-active=8",
                    "spring.datasource.druid.oracle.max-wait=10000",
                    "spring.datasource.druid.oracle.connect-timeout=5000",
                    "spring.datasource.druid.oracle.socket-timeout=30000");

    @Test
    void disabledByDefaultWithoutCredentials()
    {
        runner.run(context -> {
            assertThat(context).hasNotFailed();
            assertThat(context).doesNotHaveBean("oracleDataSource");
        });
    }

    @Test
    void explicitlyDisabledIgnoresIncompleteConnectionConfiguration()
    {
        runner.withPropertyValues("spring.datasource.druid.oracle.enabled=false").run(context -> {
            assertThat(context).hasNotFailed();
            assertThat(context).doesNotHaveBean("oracleDataSource");
        });
    }

    @Test
    void enabledUsesIndependentOraclePoolWithoutOpeningNetworkConnections()
    {
        enabled().run(context -> {
            assertThat(context).hasNotFailed();
            DruidDataSource pool = context.getBean("oracleDataSource", DruidDataSource.class);
            assertThat(pool.isInited()).isFalse();
            assertThat(pool.getDriverClassName()).isEqualTo("oracle.jdbc.OracleDriver");
            assertThat(pool.getValidationQuery()).isEqualTo("SELECT 1 FROM DUAL");
            assertThat(pool.getMaxActive()).isEqualTo(8);
            assertThat(pool.getConnectTimeout()).isEqualTo(5000);
            assertThat(pool.getSocketTimeout()).isEqualTo(30000);
            assertThat(pool.getProxyFilters()).hasSize(2);
            StatFilter stat = (StatFilter) pool.getProxyFilters().get(0);
            WallFilter wall = (WallFilter) pool.getProxyFilters().get(1);
            assertThat(stat.getDbType().name()).isEqualTo("oracle");
            assertThat(wall.getDbType()).isEqualTo("oracle");
            assertThat(wall.getConfig().isMultiStatementAllow()).isFalse();
        });
    }

    @Test
    void enabledMissingPasswordFailsStartupWithoutLeakingOtherCredentials()
    {
        enabled().withPropertyValues("spring.datasource.druid.oracle.password=").run(context -> {
            assertThat(context).hasFailed();
            assertThat(context.getStartupFailure()).hasRootCauseMessage(
                    "ORACLE_DATABASE_PASSWORD is required when Oracle is enabled");
        });
    }

    @Test
    void rejectsNonOracleUrlAndInvalidPoolBounds()
    {
        enabled().withPropertyValues("spring.datasource.druid.oracle.url=jdbc:postgresql://localhost/test")
                .run(context -> assertThat(context).hasFailed());
        enabled().withPropertyValues("spring.datasource.druid.oracle.initial-size=9")
                .run(context -> assertThat(context.getStartupFailure())
                        .hasRootCauseMessage("Invalid Oracle connection pool sizes"));
        enabled().withPropertyValues("spring.datasource.druid.oracle.socket-timeout=0")
                .run(context -> assertThat(context.getStartupFailure())
                        .hasRootCauseMessage("Oracle connection timeouts must be positive milliseconds"));
    }

    private ApplicationContextRunner enabled()
    {
        return runner.withPropertyValues(
                "spring.datasource.druid.oracle.enabled=true",
                "spring.datasource.druid.oracle.url=jdbc:oracle:thin:@//localhost:1521/test",
                "spring.datasource.druid.oracle.username=test-user",
                "spring.datasource.druid.oracle.password=test-only-placeholder");
    }
}
