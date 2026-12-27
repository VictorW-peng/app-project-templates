package com.app.core.security.handle;

import java.io.IOException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.core.Authentication;
import org.springframework.security.web.authentication.logout.LogoutSuccessHandler;
import org.springframework.stereotype.Component;
import com.app.common.core.service.AccessAudit;
import com.app.core.config.properties.SessionProperties;
import com.app.core.security.filter.Credential;
import com.app.core.web.exception.AuthErrorResponse;
import com.app.core.web.service.TokenService;

@Component
public class LogoutSuccessHandlerImpl implements LogoutSuccessHandler
{
    private final TokenService tokens;
    private final SessionProperties settings;
    private final AccessAudit audit;

    public LogoutSuccessHandlerImpl(TokenService tokens, SessionProperties settings, AccessAudit audit)
    {
        this.tokens = tokens;
        this.settings = settings;
        this.audit = audit;
    }

    @Override
    public void onLogoutSuccess(HttpServletRequest request, HttpServletResponse response, Authentication authentication)
            throws IOException
    {
        var credential = (Credential) request.getAttribute(Credential.ATTRIBUTE);
        if (credential == null || credential.token() == null || credential.token().isBlank())
        {
            AuthErrorResponse.render(response, 401, "unauthenticated", "未携带登录凭据。");
            return;
        }
        Long actor = tokens.revoke(credential);
        audit.signedOut(actor);
        if (credential.browser()) response.addHeader("Set-Cookie", settings.cookie("", 0));
        response.setStatus(204);
    }
}
