package com.platform.core.cache;

import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Objects;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;
import javax.sql.DataSource;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.jdbc.datasource.DataSourceTransactionManager;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;
import com.platform.common.core.cache.CachePattern;
import com.platform.common.core.cache.CacheService;
import com.platform.core.cache.persistence.DatabaseCacheMapper;
import com.platform.core.config.FastJson2JsonRedisSerializer;
import com.platform.core.config.PrefixedRedisKeySerializer;

/** Shared PostgreSQL cache; each operation commits independently of business transactions. */
@Service
@ConditionalOnProperty(name = "platform.cache.type", havingValue = "database")
public class DatabaseCacheService implements CacheService
{
    private final DatabaseCacheMapper mapper;
    private final String namespace;
    private final int cleanupBatchSize;
    private final TransactionTemplate transaction;
    private final FastJson2JsonRedisSerializer<Object> serializer = new FastJson2JsonRedisSerializer<>(Object.class);

    public DatabaseCacheService(DatabaseCacheMapper mapper, @Qualifier("masterDataSource") DataSource master,
            @Value("${platform.cache.key-prefix}") String prefix,
            @Value("${platform.cache.database.cleanup-batch-size:1000}") int cleanupBatchSize,
            @Value("${platform.cache.database.cleanup-interval-ms:60000}") long cleanupIntervalMillis)
    {
        this.mapper = mapper;
        // Reuse the existing namespace validation and value format for both backends.
        new PrefixedRedisKeySerializer(prefix);
        this.namespace = prefix.endsWith(":") ? prefix : prefix + ":";
        if (cleanupBatchSize < 1 || cleanupBatchSize > 10000)
        {
            throw new IllegalArgumentException("CACHE_DB_CLEANUP_BATCH_SIZE must be between 1 and 10000");
        }
        this.cleanupBatchSize = cleanupBatchSize;
        if (cleanupIntervalMillis < 1)
        {
            throw new IllegalArgumentException("CACHE_DB_CLEANUP_INTERVAL_MS must be positive");
        }
        transaction = new TransactionTemplate(new DataSourceTransactionManager(master));
        transaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        transaction.setIsolationLevel(TransactionDefinition.ISOLATION_READ_COMMITTED);
        transaction.setTimeout(10);
    }

    private <T> T execute(Supplier<T> work)
    {
        return transaction.execute(status -> work.get());
    }

    private String key(String key)
    {
        if (key == null || key.length() > 512)
        {
            throw new IllegalArgumentException("Cache key must not be null or exceed 512 characters");
        }
        return key;
    }

    private String encode(Object value)
    {
        return new String(serializer.serialize(Objects.requireNonNull(value, "Cache value")), StandardCharsets.UTF_8);
    }

    @SuppressWarnings("unchecked")
    private <T> T decode(String value)
    {
        return value == null ? null : (T) serializer.deserialize(value.getBytes(StandardCharsets.UTF_8));
    }

    private long ttl(long timeout, TimeUnit unit)
    {
        long millis = unit.toMillis(timeout);
        if (millis < 1)
        {
            throw new IllegalArgumentException("Cache TTL must be at least one millisecond");
        }
        return millis;
    }

    @Override
    public <T> void setCacheObject(String key, T value)
    {
        execute(() -> mapper.put(namespace, key(key), encode(value), null));
    }

    @Override
    public <T> void setCacheObject(String key, T value, Integer timeout, TimeUnit unit)
    {
        execute(() -> mapper.put(namespace, key(key), encode(value), ttl(timeout, unit)));
    }

    @Override
    public <T> T getCacheObject(String key)
    {
        return decode(execute(() -> mapper.get(namespace, key(key))));
    }

    @Override
    public <T> T getAndDelete(String key)
    {
        return decode(execute(() -> mapper.consume(namespace, key(key))));
    }

    @Override
    public boolean deleteObject(String key)
    {
        return deleteObject(List.of(key(key)));
    }

    @Override
    public boolean deleteObject(Collection<String> keys)
    {
        List<String> values = new ArrayList<>(keys);
        values.forEach(this::key);
        return execute(() -> {
            int deleted = 0;
            for (int start = 0; start < values.size(); start += 1000)
            {
                deleted += mapper.delete(namespace, values.subList(start, Math.min(start + 1000, values.size())));
            }
            return deleted > 0;
        });
    }

    @Override
    public Boolean hasKey(String key)
    {
        return execute(() -> mapper.exists(namespace, key(key)));
    }

    @Override
    public boolean expire(String key, long timeout, TimeUnit unit)
    {
        return execute(() -> mapper.expire(namespace, key(key), unit.toMillis(timeout))) > 0;
    }

    @Override
    public long getExpire(String key)
    {
        Long ttl = execute(() -> mapper.ttl(namespace, key(key)));
        return ttl == null ? -2 : ttl;
    }

    @Override
    public Collection<String> keys(String pattern)
    {
        return execute(() -> mapper.keys(namespace, CachePattern.toSqlLike(pattern)));
    }

    @Override
    public boolean setIfAbsent(String key, Object value, long timeout, TimeUnit unit)
    {
        return execute(() -> mapper.putIfAbsent(namespace, key(key), encode(value), ttl(timeout, unit))) > 0;
    }

    @Override
    public long increment(String key, int limit, long timeout, TimeUnit unit, boolean renewTtl)
    {
        if (limit < 1)
        {
            throw new IllegalArgumentException("Cache counter limit must be positive");
        }
        return execute(() -> mapper.increment(namespace, key(key), limit, ttl(timeout, unit), renewTtl));
    }

    @Scheduled(fixedDelayString = "${platform.cache.database.cleanup-interval-ms:60000}",
            initialDelayString = "${platform.cache.database.cleanup-interval-ms:60000}")
    public void cleanupExpired()
    {
        execute(() -> mapper.cleanup(namespace, cleanupBatchSize));
    }
}
