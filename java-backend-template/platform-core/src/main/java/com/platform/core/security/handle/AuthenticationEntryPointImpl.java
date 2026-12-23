package com.platform.core.security.handle;

import java.io.IOException;
import java.io.Serializable;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.core.AuthenticationException;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.stereotype.Component;
import com.alibaba.fastjson2.JSON;
import com.platform.common.constant.HttpStatus;
import com.platform.common.core.domain.AjaxResult;
import com.platform.common.error.CommonErrorCode;
import com.platform.common.utils.StringUtils;
import com.platform.core.web.exception.AuthErrorResponse;

/**
 * 认证失败处理类 返回未授权
 * 
 * @author platform
 */
@Component
public class AuthenticationEntryPointImpl implements AuthenticationEntryPoint, Serializable
{
    private static final long serialVersionUID = -8970718410437077606L;

    @Override
    public void commence(HttpServletRequest request, HttpServletResponse response, AuthenticationException e)
            throws IOException
    {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        if (path.startsWith("/auth/"))
        {
            // 认证契约端点：未携带或失效令牌返回真实 401 与契约错误体。
            AuthErrorResponse.render(response, HttpServletResponse.SC_UNAUTHORIZED, "unauthenticated", "未携带令牌或令牌已失效。");
            return;
        }
        String msg = StringUtils.format("请求访问：{}，认证失败，无法访问系统资源", request.getRequestURI());
        // 业务接口沿用 errorCode 词表，但按接口规范返回真实 401。
        response.setStatus(HttpServletResponse.SC_UNAUTHORIZED);
        response.setContentType("application/json");
        response.setCharacterEncoding("utf-8");
        response.getWriter().print(JSON.toJSONString(AjaxResult.error(CommonErrorCode.UNAUTHORIZED, msg)));
    }
}
