package com.platform.common.core.cache;

/** The shared API deliberately supports only exact keys and literal prefixes. */
public final class CachePattern
{
    private CachePattern() { }

    public static void validate(String pattern)
    {
        if (pattern == null || pattern.indexOf('?') >= 0 || pattern.indexOf('[') >= 0
                || pattern.indexOf(']') >= 0 || pattern.indexOf('\\') >= 0
                || (pattern.indexOf('*') >= 0 && pattern.indexOf('*') != pattern.length() - 1))
        {
            throw new IllegalArgumentException("Cache pattern must be an exact key or a literal prefix ending in '*'");
        }
    }

    public static String toSqlLike(String pattern)
    {
        validate(pattern);
        return pattern.replace("!", "!!").replace("%", "!%")
                .replace("_", "!_").replace("*", "%");
    }
}
