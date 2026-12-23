package com.platform.core.config;

import org.springframework.boot.autoconfigure.AutoConfigurationImportFilter;
import org.springframework.boot.autoconfigure.AutoConfigurationMetadata;
import org.springframework.context.EnvironmentAware;
import org.springframework.core.env.Environment;

/** Disable Redis clients, repositories and health auto-configurations in database mode. */
public final class CacheAutoConfigurationFilter implements AutoConfigurationImportFilter, EnvironmentAware
{
    private Environment environment;

    @Override
    public void setEnvironment(Environment environment)
    {
        this.environment = environment;
    }

    @Override
    public boolean[] match(String[] classes, AutoConfigurationMetadata metadata)
    {
        String type = environment.getProperty("platform.cache.type", "redis");
        if (!"redis".equals(type) && !"database".equals(type))
        {
            throw new IllegalArgumentException("CACHE_TYPE must be redis or database");
        }
        boolean[] result = new boolean[classes.length];
        for (int i = 0; i < classes.length; i++)
        {
            result[i] = classes[i] == null || !"database".equals(type)
                    || !classes[i].startsWith("org.springframework.boot.") || !classes[i].contains(".redis.");
        }
        return result;
    }
}
