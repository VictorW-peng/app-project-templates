package com.platform.core.web.exception;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;
import jakarta.servlet.http.HttpServletResponse;

import com.alibaba.fastjson2.JSON;
import com.alibaba.fastjson2.JSONWriter;

/**
 * 认证契约错误响应：按 standards/auth-contract.md 输出 {"error":{"code","message","details"}}。
 */
public final class AuthErrorResponse
{
    private AuthErrorResponse()
    {
    }

    public static Map<String, Object> body(String code, String message, Object details)
    {
        Map<String, Object> error = new LinkedHashMap<>();
        error.put("code", code);
        error.put("message", message);
        error.put("details", details);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("error", error);
        return body;
    }

    public static void render(HttpServletResponse response, int status, String code, String message) throws IOException
    {
        response.setStatus(status);
        response.setContentType("application/json");
        response.setCharacterEncoding("utf-8");
        response.getWriter().print(JSON.toJSONString(body(code, message, null), JSONWriter.Feature.WriteNulls));
    }
}
