package com.platform.common.utils;

import java.util.regex.Pattern;

/**
 * 写入普通日志和操作审计前的敏感信息兜底。
 */
public final class SensitiveDataMasker
{
    private static final String SENSITIVE_KEYS = "password|passwd|pwd|oldPassword|newPassword|confirmPassword|"
            + "token|accessToken|refreshToken|authorization|secret|clientSecret|apiKey|"
            + "phone|mobile|phonenumber|email|idCard|bankCard";

    private static final Pattern JSON_VALUE = Pattern.compile(
            "(?i)(\\\"(?:" + SENSITIVE_KEYS + ")\\\"\\s*:\\s*)\\\"(?:\\\\.|[^\\\"])*\\\"");

    private static final Pattern KEY_VALUE = Pattern.compile(
            "(?i)((?:^|[?&\\s,])(?:" + SENSITIVE_KEYS + ")\\s*=\\s*)[^&\\s,]+");

    private static final Pattern BEARER_TOKEN = Pattern.compile("(?i)\\bBearer\\s+[A-Za-z0-9._~+/-]+=*");

    private SensitiveDataMasker()
    {
    }

    public static String mask(String value)
    {
        if (StringUtils.isEmpty(value))
        {
            return value;
        }
        String masked = BEARER_TOKEN.matcher(value).replaceAll("Bearer ***");
        masked = JSON_VALUE.matcher(masked).replaceAll("$1\\\"***\\\"");
        return KEY_VALUE.matcher(masked).replaceAll("$1***");
    }
}
