package com.platform.core.config;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.mock;
import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import org.springframework.data.redis.connection.RedisConnectionFactory;
import org.springframework.data.redis.serializer.RedisSerializer;
class PrefixedRedisKeySerializerTest {
    @Test void roundTripAndIsolation() {
        var s = new PrefixedRedisKeySerializer("project:production");
        byte[] raw = s.serialize("字典:类型");
        assertThat(new String(raw, StandardCharsets.UTF_8)).isEqualTo("project:production:字典:类型");
        assertThat(s.deserialize(raw)).isEqualTo("字典:类型");
        assertThat(s.serialize(s.deserialize(raw))).isEqualTo(raw);
        assertThat(s.serialize(null)).isNull();
        assertThat(s.deserialize(null)).isNull();
        assertThatThrownBy(() -> s.deserialize("other:key".getBytes(StandardCharsets.UTF_8)))
            .isInstanceOf(org.springframework.data.redis.serializer.SerializationException.class);
    }
    @Test void rejectsUnsafePrefixes() {
        for (String p : new String[] {"", " ", "*", "app?", "app[ab]", "a".repeat(129)}) {
            assertThatIllegalArgumentException().isThrownBy(() -> new PrefixedRedisKeySerializer(p));
        }
    }
    @Test @SuppressWarnings("unchecked") void configPrefixesPatternsButNotHashFields() {
        var t = new RedisConfig().redisTemplate(mock(RedisConnectionFactory.class), "app:production:");
        var keys = (RedisSerializer<String>) t.getKeySerializer();
        var fields = (RedisSerializer<String>) t.getHashKeySerializer();
        assertThat(new String(keys.serialize("sys_dict:*"), StandardCharsets.UTF_8)).isEqualTo("app:production:sys_dict:*");
        assertThat(new String(fields.serialize("name"), StandardCharsets.UTF_8)).isEqualTo("name");
    }
}
