package com.platform.core.config;

import org.springframework.data.redis.serializer.RedisSerializer;
import org.springframework.data.redis.serializer.SerializationException;
import org.springframework.data.redis.serializer.StringRedisSerializer;

/** Redis 顶层 key 的命名空间；Hash 字段不使用此序列化器。 */
public final class PrefixedRedisKeySerializer implements RedisSerializer<String>
{
    private final String prefix;
    private final StringRedisSerializer strings = new StringRedisSerializer();

    public PrefixedRedisKeySerializer(String prefix)
    {
        if (prefix == null || !prefix.matches("[A-Za-z0-9][A-Za-z0-9:_-]{0,127}"))
        {
            throw new IllegalArgumentException("REDIS_KEY_PREFIX must be a non-empty namespace without wildcards (max 128 characters)");
        }
        this.prefix = prefix.endsWith(":") ? prefix : prefix + ":";
    }

    @Override
    public byte[] serialize(String key) throws SerializationException
    {
        return key == null ? null : strings.serialize(prefix + key);
    }

    @Override
    public String deserialize(byte[] bytes) throws SerializationException
    {
        String key = strings.deserialize(bytes);
        if (key == null)
        {
            return null;
        }
        if (!key.startsWith(prefix))
        {
            throw new SerializationException("Redis key does not belong to this namespace");
        }
        return key.substring(prefix.length());
    }
}
