package com.platform.web.cache;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;
import java.util.stream.IntStream;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.transaction.support.TransactionTemplate;
import com.platform.common.core.domain.model.LoginUser;
import com.platform.core.cache.DatabaseCacheService;
import com.platform.core.config.DatabaseCacheConfig;

/** Opt-in: DBA must prepare the table in a disposable local database. Never executes DDL. */
@EnabledIfEnvironmentVariable(named = "CACHE_TEST_DATABASE_URL", matches = "jdbc:postgresql://(127\\.0\\.0\\.1|localhost)(:.*|/.*)")
class DatabaseCacheIntegrationTest
{
    private DriverManagerDataSource source;
    private DatabaseCacheService first;
    private DatabaseCacheService second;
    private DatabaseCacheService isolated;

    @BeforeEach
    void connect() throws Exception
    {
        source = new DriverManagerDataSource(System.getenv("CACHE_TEST_DATABASE_URL"),
                System.getenv("CACHE_TEST_DATABASE_USERNAME"), System.getenv("CACHE_TEST_DATABASE_PASSWORD"));
        String namespace = "cache-test:" + UUID.randomUUID() + ":";
        var config = new DatabaseCacheConfig();
        first = new DatabaseCacheService(config.databaseCacheMapper(source), source, namespace, 1000, 60000);
        second = new DatabaseCacheService(config.databaseCacheMapper(source), source, namespace, 1000, 60000);
        isolated = new DatabaseCacheService(config.databaseCacheMapper(source), source, namespace + "isolated:", 1000, 60000);
    }

    @AfterEach
    void cleanup()
    {
        for (var cache : List.of(first, isolated))
        {
            cache.deleteObject(cache.keys("*"));
            cache.cleanupExpired();
        }
    }

    @Test
    void instancesShareTypedSessionsButNamespacesRemainIsolated()
    {
        LoginUser user = new LoginUser();
        user.setUserId(42L);
        first.setCacheObject("session", user, 2, TimeUnit.MINUTES);
        LoginUser stored = second.getCacheObject("session");
        assertThat(stored.getUserId()).isEqualTo(42L);
        assertThat(isolated.hasKey("session")).isFalse();
        assertThat(second.getExpire("session")).isBetween(1L, 120L);

        first.setCacheObject("sys_config:a", "value");
        first.setCacheObject("sysXconfig:a", "keep");
        assertThat(first.keys("sys_config:*")).containsExactly("sys_config:a");
        second.deleteObject(second.keys("sys_config:*"));
        assertThat(first.hasKey("sysXconfig:a")).isTrue();
        assertThat(first.getExpire("sysXconfig:a")).isEqualTo(-1);
    }

    @Test
    void expiredRowsCannotBeReadAndCanBeClaimedAgain()
    {
        first.setCacheObject("expired", "old", 1, TimeUnit.MINUTES);
        assertThat(second.expire("expired", 0, TimeUnit.SECONDS)).isTrue();
        assertThat(first.hasKey("expired")).isFalse();
        assertThat(first.getExpire("expired")).isEqualTo(-2);
        assertThat(first.<String>getCacheObject("expired")).isNull();
        assertThat(second.setIfAbsent("expired", "new", 1, TimeUnit.MINUTES)).isTrue();
        assertThat(first.<String>getAndDelete("expired")).isEqualTo("new");
        assertThat(second.<String>getAndDelete("expired")).isNull();
    }

    @Test
    void concurrentCountersClaimsAndCaptchaConsumptionAreAtomic() throws Exception
    {
        var pool = Executors.newFixedThreadPool(8);
        try
        {
            List<Callable<Long>> increments = IntStream.range(0, 32)
                    .mapToObj(i -> (Callable<Long>) () -> (i % 2 == 0 ? first : second)
                            .increment("limit", 5, 1, TimeUnit.MINUTES, false)).toList();
            List<Future<Long>> counts = pool.invokeAll(increments);
            int accepted = 0;
            for (var count : counts)
            {
                if (count.get() <= 5) accepted++;
            }
            assertThat(accepted).isEqualTo(5);

            List<Callable<Boolean>> claims = IntStream.range(0, 16)
                    .mapToObj(i -> (Callable<Boolean>) () -> (i % 2 == 0 ? first : second)
                            .setIfAbsent("repeat", true, 1, TimeUnit.MINUTES)).toList();
            int claimed = 0;
            for (var claim : pool.invokeAll(claims))
            {
                if (claim.get()) claimed++;
            }
            assertThat(claimed).isEqualTo(1);

            first.setCacheObject("captcha", "1234", 1, TimeUnit.MINUTES);
            List<Callable<String>> consumes = IntStream.range(0, 16)
                    .mapToObj(i -> (Callable<String>) () -> (i % 2 == 0 ? first : second)
                            .getAndDelete("captcha")).toList();
            int consumed = 0;
            for (var value : pool.invokeAll(consumes))
            {
                if (value.get() != null) consumed++;
            }
            assertThat(consumed).isEqualTo(1);
        }
        finally
        {
            pool.shutdownNow();
        }
    }

    @Test
    void failedBusinessTransactionDoesNotRollbackSecurityCounters()
    {
        TransactionTemplate outer = new TransactionTemplate(new DataSourceTransactionManager(source));
        outer.executeWithoutResult(status -> {
            first.increment("failures", 5, 1, TimeUnit.MINUTES, true);
            status.setRollbackOnly();
        });
        Number count = second.getCacheObject("failures");
        assertThat(count.longValue()).isEqualTo(1L);
    }
}
