package com.platform.common.utils;

import org.slf4j.MDC;

/**
 * 统一请求上下文。MDC 字段会由 Spring Boot 结构化日志自动写入 JSON。
 */
public final class RequestContext
{
    public static final String REQUEST_ID_HEADER = "X-Request-ID";
    public static final String REQUEST_ID_MDC_KEY = "requestId";
    public static final String REQUEST_METHOD_MDC_KEY = "requestMethod";
    public static final String REQUEST_PATH_MDC_KEY = "requestPath";
    public static final String USER_ID_MDC_KEY = "userId";

    private RequestContext()
    {
    }

    public static String getRequestId()
    {
        return MDC.get(REQUEST_ID_MDC_KEY);
    }

    public static void clear()
    {
        MDC.remove(REQUEST_ID_MDC_KEY);
        MDC.remove(REQUEST_METHOD_MDC_KEY);
        MDC.remove(REQUEST_PATH_MDC_KEY);
        MDC.remove(USER_ID_MDC_KEY);
    }
}
