package com.app.core.security.handle;

import java.io.IOException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.stereotype.Component;
import com.alibaba.fastjson2.JSON;
import com.app.common.core.domain.AjaxResult;
import com.app.common.error.CommonErrorCode;
import com.app.core.web.exception.AuthErrorResponse;

@Component
public class AuthenticationEntryPointImpl implements AuthenticationEntryPoint
{
    @Override
    public void commence(HttpServletRequest request, HttpServletResponse response, AuthenticationException failure)
            throws IOException
    {
        render(request, response, CommonErrorCode.UNAUTHORIZED);
    }

    public static void render(HttpServletRequest request, HttpServletResponse response, CommonErrorCode code)
            throws IOException
    {
        response.setHeader("Cache-Control", "no-store");
        if (request.getRequestURI().substring(request.getContextPath().length()).startsWith("/auth/"))
        {
            String name = switch (code)
            {
                case INVALID_ARGUMENT -> "invalid_request";
                case FORBIDDEN -> "permission_denied";
                case UNAUTHORIZED -> "unauthenticated";
                default -> "internal_error";
            };
            AuthErrorResponse.render(response, code.getStatusCode(), name, code.getDefaultMessage());
            return;
        }
        response.setStatus(code.getStatusCode());
        response.setContentType("application/json");
        response.setCharacterEncoding("utf-8");
        response.getWriter().print(JSON.toJSONString(AjaxResult.error(code)));
    }
}
