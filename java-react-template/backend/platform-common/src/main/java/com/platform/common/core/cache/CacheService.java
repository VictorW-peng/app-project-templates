package com.platform.common.core.cache;

import java.util.Collection;
import java.util.concurrent.TimeUnit;

/** Shared cache contract. All keys are logical keys without a namespace. */
public interface CacheService
{
    <T> void setCacheObject(String key, T value);

    <T> void setCacheObject(String key, T value, Integer timeout, TimeUnit unit);

    <T> T getCacheObject(String key);

    /** Atomically consume a value, including when it is used as a captcha. */
    <T> T getAndDelete(String key);

    boolean deleteObject(String key);

    boolean deleteObject(Collection<String> keys);

    Boolean hasKey(String key);

    boolean expire(String key, long timeout, TimeUnit unit);

    default boolean expire(String key, long timeout)
    {
        return expire(key, timeout, TimeUnit.SECONDS);
    }

    /** Remaining whole seconds, -1 for persistent, -2 for absent/expired. */
    long getExpire(String key);

    /** Exact key or a literal prefix followed by one trailing '*'. */
    Collection<String> keys(String pattern);

    boolean setIfAbsent(String key, Object value, long timeout, TimeUnit unit);

    /** Saturates at limit + 1. Optionally renew TTL on each increment. */
    long increment(String key, int limit, long timeout, TimeUnit unit, boolean renewTtl);

    /** Read-only dependency probe; must also detect a missing database cache table. */
    default void checkHealth()
    {
        hasKey("__cache_health__");
    }
}
