package com.platform.core.config;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verifyNoInteractions;

import javax.sql.DataSource;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.cache.CacheManager;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.core.RedisTemplate;
import org.springframework.mock.env.MockEnvironment;
import com.platform.common.core.cache.CachePattern;
import com.platform.common.core.cache.CacheService;
import com.platform.common.core.redis.RedisCache;
import com.platform.core.cache.DatabaseCacheService;

class CacheBackendSelectionTest
{
    @Test
    void databaseModeNeedsNeitherRedisBeansNorRedisConnectionProperties()
    {
        DataSource master = mock(DataSource.class);
        new ApplicationContextRunner()
                .withBean("masterDataSource", DataSource.class, () -> master)
                .withUserConfiguration(RedisConfig.class, RedisCache.class,
                        DatabaseCacheConfig.class, DatabaseCacheService.class)
                .withPropertyValues("platform.cache.type=database", "platform.cache.key-prefix=test:database:")
                .run(context -> {
                    assertThat(context).hasNotFailed().hasSingleBean(CacheService.class)
                            .doesNotHaveBean(RedisCache.class).doesNotHaveBean(RedisTemplate.class)
                            .doesNotHaveBean(RedisConnectionFactory.class);
                    assertThat(context.getBean(CacheService.class)).isInstanceOf(DatabaseCacheService.class);
                    verifyNoInteractions(master);
                });
    }

    @Test
    void missingSwitchPreservesRedisDefaultAndDoesNotNeedCacheTable()
    {
        new ApplicationContextRunner()
                .withBean(RedisConnectionFactory.class, () -> mock(RedisConnectionFactory.class))
                .withBean(CacheManager.class, () -> mock(CacheManager.class))
                .withUserConfiguration(RedisConfig.class, RedisCache.class,
                        DatabaseCacheConfig.class, DatabaseCacheService.class)
                .withPropertyValues("platform.redis.key-prefix=test:redis:")
                .run(context -> assertThat(context).hasNotFailed().hasSingleBean(CacheService.class)
                        .hasSingleBean(RedisCache.class).doesNotHaveBean(DatabaseCacheService.class));
    }

    @Test
    void filterRemovesOnlyBootRedisAutoConfigurationsInDatabaseMode()
    {
        CacheAutoConfigurationFilter filter = new CacheAutoConfigurationFilter();
        filter.setEnvironment(new MockEnvironment().withProperty("platform.cache.type", "database"));
        assertThat(filter.match(new String[] {
                "org.springframework.boot.data.redis.autoconfigure.DataRedisAutoConfiguration",
                "org.springframework.boot.data.redis.autoconfigure.health.DataRedisHealthContributorAutoConfiguration",
                "org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration", null
        }, null)).containsExactly(false, false, true, true);

        filter.setEnvironment(new MockEnvironment().withProperty("platform.cache.type", "invalid"));
        assertThatThrownBy(() -> filter.match(new String[0], null))
                .isInstanceOf(IllegalArgumentException.class).hasMessageContaining("CACHE_TYPE");
    }

    @Test
    void sqlPrefixEscapesWildcardsInsteadOfClearingUnrelatedKeys()
    {
        assertThat(CachePattern.toSqlLike("sys_config:100%!*" )).isEqualTo("sys!_config:100!%!!%");
        assertThatThrownBy(() -> CachePattern.toSqlLike("a*b*"))
                .isInstanceOf(IllegalArgumentException.class);
    }
}
