package com.platform.core.security.handle;

import java.io.IOException;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.authentication.logout.LogoutSuccessHandler;
import com.platform.common.constant.Constants;
import com.platform.common.core.domain.model.LoginUser;
import com.platform.common.utils.MessageUtils;
import com.platform.common.utils.StringUtils;
import com.platform.core.manager.AsyncManager;
import com.platform.core.manager.factory.AsyncFactory;
import com.platform.core.web.exception.AuthErrorResponse;
import com.platform.core.web.service.TokenService;

/**
 * 自定义退出处理类 返回成功
 * 
 * @author platform
 */
@Configuration
public class LogoutSuccessHandlerImpl implements LogoutSuccessHandler
{
    @Autowired
    private TokenService tokenService;

    /**
     * 退出处理
     * 
     * @return
     */
    @Override
    public void onLogoutSuccess(HttpServletRequest request, HttpServletResponse response, Authentication authentication)
            throws IOException, ServletException
    {
        LoginUser loginUser = tokenService.getLoginUser(request);
        if (StringUtils.isNull(loginUser) && !hasBearerToken(request))
        {
            // 未携带令牌的退出按认证契约返回 401，不渲染成功。
            AuthErrorResponse.render(response, HttpServletResponse.SC_UNAUTHORIZED, "unauthenticated", "未携带令牌或令牌已失效。");
            return;
        }
        if (StringUtils.isNotNull(loginUser))
        {
            String userName = loginUser.getUsername();
            // 删除用户缓存记录
            tokenService.delLoginUser(loginUser.getToken());
            // 记录用户退出日志
            AsyncManager.me().execute(AsyncFactory.recordLogininfor(userName, Constants.LOGOUT, MessageUtils.message("user.logout.success")));
        }
        // 认证契约：退出成功返回 204，无响应体；令牌已失效时同样返回 204。
        response.setStatus(HttpServletResponse.SC_NO_CONTENT);
    }

    private boolean hasBearerToken(HttpServletRequest request)
    {
        String header = request.getHeader("Authorization");
        return StringUtils.isNotEmpty(header) && header.startsWith(Constants.TOKEN_PREFIX)
                && StringUtils.isNotEmpty(header.substring(Constants.TOKEN_PREFIX.length()).trim());
    }
}
