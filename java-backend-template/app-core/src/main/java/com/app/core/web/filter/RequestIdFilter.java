package com.app.core.web.filter;

import java.io.IOException;
import java.util.Collections;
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
import com.app.common.core.service.AgentAccess.Call;
import com.app.common.utils.RequestContext;
import com.app.core.web.service.AgentBridge;

/**
 * 接收或生成请求 ID，并贯穿响应头与结构化日志。
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class RequestIdFilter extends OncePerRequestFilter
{
    private static final Logger log = LoggerFactory.getLogger(RequestIdFilter.class);

    private static final Pattern SAFE_REQUEST_ID = Pattern.compile("[A-Za-z0-9._-]{1,64}");

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain filterChain)
            throws ServletException, IOException
    {
        long startNanos = System.nanoTime();
        String requestId = resolveRequestId(request);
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

    private static String resolveRequestId(HttpServletRequest request)
    {
        var ids = Collections.list(request.getHeaders(RequestContext.REQUEST_ID_HEADER));
        String id = ids.size() == 1 ? ids.get(0) : null;
        if (id != null && SAFE_REQUEST_ID.matcher(id).matches() && !isCredential(request, id))
        {
            if (!request.getRequestURI().startsWith(request.getContextPath() + AgentBridge.ROOT)) return id;
            // 解析出 session_ref 前不把调用方的 ID 写入日志、审计或响应，提前失败时沿用新 ID。
            request.setAttribute(Call.REQUEST_ID_CANDIDATE, id);
        }
        return UUID.randomUUID().toString().replace("-", "");
    }

    private static boolean isCredential(HttpServletRequest request, String id)
    {
        if (Collections.list(request.getHeaders("X-Agent-Service-Token")).contains(id)) return true;
        for (String header : Collections.list(request.getHeaders("Authorization")))
            for (String part : header.split(","))
            {
                String value = part.trim();
                if (value.regionMatches(true, 0, "Bearer ", 0, 7) && id.equals(value.substring(7).trim())) return true;
            }
        var cookies = request.getCookies();
        if (cookies != null)
            for (var cookie : cookies)
                if (id.equals(cookie.getValue())) return true;
        for (String header : Collections.list(request.getHeaders("Cookie")))
            for (String part : header.split(";"))
            {
                int separator = part.indexOf('=');
                if (separator < 0) continue;
                String value = part.substring(separator + 1).trim();
                if (value.equals(id) || value.equals("\"" + id + "\"")) return true;
            }
        return false;
    }
}
