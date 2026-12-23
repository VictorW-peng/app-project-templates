package com.platform.core.config;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.concurrent.TimeUnit;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
import com.platform.common.core.redis.RedisCache;

/** Uses the existing explicit opt-in local Redis test endpoint. */
@EnabledIfEnvironmentVariable(named = "REDIS_TEST_PORT", matches = "[0-9]+")
class RedisCacheOperationsIntegrationTest
{
    @Test
    void countersSerializeLongTtlCorrectlyAndPreserveAtomicOperations()
    {
        var factory = new LettuceConnectionFactory("127.0.0.1", Integer.parseInt(System.getenv("REDIS_TEST_PORT")));
        factory.afterPropertiesSet();
        factory.start();
        var cache = new RedisCache();
        cache.redisTemplate = new RedisConfig().redisTemplate(factory, "cache-test:" + UUID.randomUUID() + ":");
        try
        {
            assertThat(cache.increment("counter", 2, 60000L, TimeUnit.MILLISECONDS, false)).isEqualTo(1);
            assertThat(cache.increment("counter", 2, 60000L, TimeUnit.MILLISECONDS, false)).isEqualTo(2);
            assertThat(cache.increment("counter", 2, 60000L, TimeUnit.MILLISECONDS, false)).isEqualTo(3);
            assertThat(cache.increment("counter", 2, 60000L, TimeUnit.MILLISECONDS, false)).isEqualTo(3);
            assertThat(cache.getExpire("counter")).isBetween(1L, 60L);
            assertThat(cache.setIfAbsent("repeat", true, 1, TimeUnit.MINUTES)).isTrue();
            assertThat(cache.setIfAbsent("repeat", true, 1, TimeUnit.MINUTES)).isFalse();
            cache.setCacheObject("captcha", "1234", 1, TimeUnit.MINUTES);
            assertThat(cache.<String>getAndDelete("captcha")).isEqualTo("1234");
            assertThat(cache.<String>getAndDelete("captcha")).isNull();
        }
        finally
        {
            cache.deleteObject(cache.keys("*"));
            factory.destroy();
        }
    }
}
