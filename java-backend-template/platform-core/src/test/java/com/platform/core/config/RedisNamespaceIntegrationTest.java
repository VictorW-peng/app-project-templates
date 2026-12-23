package com.platform.core.config;
import static org.assertj.core.api.Assertions.assertThat;
import java.util.List;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.data.redis.connection.lettuce.LettuceConnectionFactory;
@EnabledIfEnvironmentVariable(named = "REDIS_TEST_PORT", matches = "[0-9]+")
class RedisNamespaceIntegrationTest {
    @Test void isolatesValuesDeletionHashesAndLua() {
        var factory = new LettuceConnectionFactory("127.0.0.1", Integer.parseInt(System.getenv("REDIS_TEST_PORT")));
        factory.afterPropertiesSet(); factory.start();
        String id = "test-" + UUID.randomUUID() + ":";
        var config = new RedisConfig();
        var a = config.redisTemplate(factory, id + "first:");
        var b = config.redisTemplate(factory, id + "second:");
        try {
            a.opsForValue().set("sys_dict:test", "first");
            b.opsForValue().set("sys_dict:test", "second");
            assertThat(a.opsForValue().get("sys_dict:test")).isEqualTo("first");
            assertThat(a.keys("sys_dict:*")).containsExactly("sys_dict:test");
            a.delete(a.keys("sys_dict:*"));
            assertThat(a.hasKey("sys_dict:test")).isFalse();
            assertThat(b.opsForValue().get("sys_dict:test")).isEqualTo("second");
            a.opsForHash().put("hash", "field", "value");
            assertThat(a.opsForHash().keys("hash")).containsExactly("field");
            assertThat(b.hasKey("hash")).isFalse();
            assertThat(a.execute(config.limitScript(), List.of("rate_limit:test"), 5, 30)).isEqualTo(1L);
            assertThat(a.execute(config.limitScript(), List.of("rate_limit:test"), 5, 30)).isEqualTo(2L);
            assertThat(b.execute(config.limitScript(), List.of("rate_limit:test"), 5, 30)).isEqualTo(1L);
            assertThat(a.getExpire("rate_limit:test")).isBetween(1L, 30L);
        } finally {
            a.delete(a.keys("*")); b.delete(b.keys("*")); factory.destroy();
        }
    }
}
