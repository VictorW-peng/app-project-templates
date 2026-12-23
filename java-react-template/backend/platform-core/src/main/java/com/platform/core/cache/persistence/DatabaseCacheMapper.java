package com.platform.core.cache.persistence;

import java.util.Collection;
import java.util.List;
import org.apache.ibatis.annotations.Param;

/** Explicitly bound to MASTER by DatabaseCacheConfig, outside the dynamic mapper scan. */
public interface DatabaseCacheMapper
{
    String get(@Param("namespace") String namespace, @Param("key") String key);

    String consume(@Param("namespace") String namespace, @Param("key") String key);

    int put(@Param("namespace") String namespace, @Param("key") String key,
            @Param("value") String value, @Param("ttl") Long ttl);

    int putIfAbsent(@Param("namespace") String namespace, @Param("key") String key,
            @Param("value") String value, @Param("ttl") long ttl);

    int delete(@Param("namespace") String namespace, @Param("keys") Collection<String> keys);

    boolean exists(@Param("namespace") String namespace, @Param("key") String key);

    int expire(@Param("namespace") String namespace, @Param("key") String key, @Param("ttl") long ttl);

    Long ttl(@Param("namespace") String namespace, @Param("key") String key);

    List<String> keys(@Param("namespace") String namespace, @Param("pattern") String pattern);

    long increment(@Param("namespace") String namespace, @Param("key") String key,
            @Param("limit") int limit, @Param("ttl") long ttl, @Param("renew") boolean renew);

    int cleanup(@Param("namespace") String namespace, @Param("batchSize") int batchSize);
}
