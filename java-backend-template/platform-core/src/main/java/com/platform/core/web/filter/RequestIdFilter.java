package com.platform.core.web.filter;

import java.io.IOException;
import java.util.UUID;
import java.util.regex.Pattern;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import com.platform.common.utils.RequestContext;

/**
 * 接收或生成请求 ID，并贯穿响应头与结构化日志。
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class RequestIdFilter extends OncePerRequestFilter
{
    private static final Logger log = LoggerFactory.getLogger(RequestIdFilter.class);

    private static final int MAX_REQUEST_ID_LENGTH = 64;
    private static final Pattern SAFE_REQUEST_ID = Pattern.compile("[A-Za-z0-9._:-]{1,64}");

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException
    {
        long startNanos = System.nanoTime();
        String requestId = resolveRequestId(request.getHeader(RequestContext.REQUEST_ID_HEADER));
        MDC.put(RequestContext.REQUEST_ID_MDC_KEY, requestId);
        MDC.put(RequestContext.REQUEST_METHOD_MDC_KEY, request.getMethod());
        MDC.put(RequestContext.REQUEST_PATH_MDC_KEY, request.getRequestURI());
        response.setHeader(RequestContext.REQUEST_ID_HEADER, requestId);
        try
        {
            filterChain.doFilter(request, response);
        }
        finally
        {
            long durationMs = (System.nanoTime() - startNanos) / 1_000_000;
            log.info("HTTP request completed status={} durationMs={}", response.getStatus(), durationMs);
            RequestContext.clear();
        }
    }

    static String resolveRequestId(String candidate)
    {
        if (candidate != null && candidate.length() <= MAX_REQUEST_ID_LENGTH && SAFE_REQUEST_ID.matcher(candidate).matches())
        {
            return candidate;
        }
        return UUID.randomUUID().toString().replace("-", "");
    }
}
