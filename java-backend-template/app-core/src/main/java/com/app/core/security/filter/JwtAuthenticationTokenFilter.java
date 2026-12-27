package com.app.core.security.filter;

import java.io.IOException;
import java.util.List;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import com.app.common.core.service.AgentAccess.Call;
import com.app.common.core.service.AgentFailure;
import com.app.core.web.service.AgentBridge;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.MDC;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.util.UrlPathHelper;
import com.app.common.core.service.AccessAudit;
import com.app.common.error.CommonErrorCode;
import com.app.common.exception.ServiceException;
import com.app.common.utils.RequestContext;
import com.app.core.config.properties.SessionProperties;
import com.app.core.security.handle.AuthenticationEntryPointImpl;
import com.app.core.web.service.TokenService;

@Component
public class JwtAuthenticationTokenFilter extends OncePerRequestFilter
{
    private final AgentBridge bridge;
    private final TokenService tokens;
    private final SessionProperties settings;
    private final AccessAudit audit;

    public JwtAuthenticationTokenFilter(TokenService tokens, SessionProperties settings, AccessAudit audit, AgentBridge bridge)
    {
        this.bridge = bridge;
        this.tokens = tokens;
        this.settings = settings;
        this.audit = audit;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException
    {
        String path = UrlPathHelper.defaultInstance.getPathWithinApplication(request);
        String method = request.getMethod();
        boolean login = "POST".equals(method) && "/auth/login".equals(path);
        boolean logout = "POST".equals(method) && "/auth/logout".equals(path);
        response.setHeader("Cache-Control", "no-store");
        if ("/xinjing/entry".equals(path))
        {
            // 首跳独立核验，禁止按旧登录恢复身份。拒绝 HEAD 和经过路径规范化的别名。
            if ("GET".equals(method) && request.getRequestURI().equals(request.getContextPath() + path))
                chain.doFilter(request, response);
            else response.setStatus(404);
            return;
        }
        if (path.startsWith("/internal/"))
        {
            internal(request, response, chain, path);
            return;
        }
        Long actor = null;
        try
        {
            Credential credential = Credential.select(request, settings, login);
            request.setAttribute(Credential.ATTRIBUTE, credential);
            if (logout && (request.getContentLengthLong() > 0 || request.getHeader("Transfer-Encoding") != null))
                throw new ServiceException(CommonErrorCode.INVALID_ARGUMENT);
            if (!login && !logout && credential.token() != null)
            {
                var user = tokens.resolve(credential);
                if (user != null)
                {
                    actor = user.getUserId();
                    MDC.put(RequestContext.USER_ID_MDC_KEY, actor.toString());
                    SecurityContextHolder.getContext().setAuthentication(
                            new UsernamePasswordAuthenticationToken(user, null, user.getAuthorities()));
                }
            }
        }
        catch (RuntimeException failure)
        {
            var code = failure instanceof ServiceException e && e.getErrorCode() instanceof CommonErrorCode known
                    ? known : CommonErrorCode.SYSTEM_ERROR;
            AuthenticationEntryPointImpl.render(request, response, code);
            rejected(request, path, actor, response.getStatus());
            return;
        }
        chain.doFilter(request, response);
        if (response.getStatus() >= 400)
        {
            if (login) actor = (Long) request.getAttribute(Credential.VERIFIED_MEMBER);
            rejected(request, path, actor, response.getStatus());
        }
    }

    private void internal(HttpServletRequest request, HttpServletResponse response, FilterChain chain, String path)
            throws ServletException, IOException
    {
        if (!bridge.matches(request, path))
        {
            response.setStatus(404);
            return;
        }
        Call call = new Call(audit, "agent:" + path.substring(AgentBridge.ROOT.length()));
        try
        {
            bridge.authenticate(request, path);
            request.setAttribute(Call.ATTRIBUTE, call);
            SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                    "agent-service", null, List.of(new SimpleGrantedAuthority(AgentBridge.AUTHORITY))));
            chain.doFilter(request, response);
        }
        catch (AgentFailure failure)
        {
            response.setStatus(failure.status);
            response.setContentType("application/json");
            response.getWriter().write("{\"error\":{\"code\":\"" + failure.getMessage() + "\"}}");
        }
        if (response.getStatus() >= 400)
        {
            try { call.record(response.getStatus()); }
            catch (RuntimeException unavailable) { logger.error("Agent rejection audit unavailable"); }
        }
    }

    private void rejected(HttpServletRequest request, String path, Long actor, int status)
    {
        String method = request.getMethod();
        String action = switch (path)
        {
            case "/auth/login", "/auth/logout", "/auth/password" -> path.substring(6);
            case "/admin/xinjing/identities" -> "GET".equals(method) ? "xinjing:list" : "xinjing:link";
            case "/business/example" -> "business:example:query";
            case "/admin/members", "/admin/members/role-options" ->
                    "POST".equals(method) ? "system:user:add" : "system:user:list";
            case "/admin/roles", "/admin/permissions" ->
                    "POST".equals(method) ? "system:role:add" : "system:role:list";
            default -> null;
        };
        Long target = "xinjing:link".equals(action) ? (Long) request.getAttribute(AccessAudit.VERIFIED_PENDING_ID) : null;
        if (path.matches("/admin/(members|roles)/[0-9]{1,19}/(status|roles|permissions)"))
        {
            try { target = Long.valueOf(path.split("/")[3]); }
            catch (NumberFormatException overflow) { /* 保留拒绝记录，不写越界输入。 */ }
            action = path.endsWith("/permissions") ? "system:role:edit"
                    : path.endsWith("/status") ? "system:user:status" : "system:user:edit";
        }
        if (action == null) return;
        try
        {
            audit.rejected(actor, action, target, status);
        }
        catch (RuntimeException unavailable)
        {
            logger.error("Access rejection audit unavailable");
        }
    }
}
