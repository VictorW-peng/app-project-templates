package com.app.core.web.service;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.Collections;
import java.util.Set;
import jakarta.servlet.http.HttpServletRequest;
import com.app.common.core.domain.model.LoginUser;
import com.app.common.core.service.AgentAccess;
import com.app.common.core.service.AgentFailure;
import com.app.common.error.CommonErrorCode;
import com.app.common.exception.ServiceException;
import com.app.core.config.properties.SessionProperties;
import com.app.core.security.filter.Credential;

public final class AgentBridge implements AgentAccess
{
    public static final String ROOT = "/internal/agent/v1/";
    public static final String RESOLVE = ROOT + "resolve";
    public static final String DECIDE = ROOT + "decide";
    public static final String LIST = ROOT + "tooling/in-use";
    public static final String AUTHORITY = "AGENT_SERVICE";
    private static final Set<String> METHODS = Set.of("GET", "HEAD", "POST", "PUT", "PATCH", "DELETE");

    private final boolean enabled;
    private final String application;
    private final byte[] secret;
    private final TokenService tokens;
    private final SessionProperties sessions;

    public AgentBridge(boolean enabled, String application, String token, String jwt,
            TokenService tokens, SessionProperties sessions)
    {
        if (enabled && (application.isBlank() || !application.equals(application.strip())
                || token.isBlank() || token.startsWith("REPLACE_WITH_") || token.equals(jwt)
                || !token.matches("[!-~]+") || token.contains(",")))
            throw new IllegalArgumentException("Invalid Agent bridge configuration");
        this.enabled = enabled;
        this.application = application;
        this.secret = token.getBytes(StandardCharsets.UTF_8);
        this.tokens = tokens;
        this.sessions = sessions;
    }

    public boolean matches(HttpServletRequest request, String path)
    {
        return enabled && "POST".equals(request.getMethod()) && Set.of(RESOLVE, DECIDE, LIST).contains(path)
                && request.getRequestURI().equals(request.getContextPath() + path);
    }

    public void authenticate(HttpServletRequest request, String path)
    {
        var headers = Collections.list(request.getHeaders("X-Agent-Service-Token"));
        if (headers.size() != 1 || !MessageDigest.isEqual(secret, headers.get(0).getBytes(StandardCharsets.UTF_8)))
            throw AgentFailure.service();
        String contentType = request.getContentType();
        if (request.getQueryString() != null || contentType == null
                || !"application/json".equalsIgnoreCase(contentType.split(";", 2)[0].strip()))
            throw AgentFailure.invalid();
        if (!RESOLVE.equals(path) && (request.getHeader("Authorization") != null
                || request.getHeader("Cookie") != null || request.getCookies() != null && request.getCookies().length > 0))
            throw AgentFailure.invalid();
    }

    private void binding(String app)
    {
        if (!enabled || !application.equals(app)) throw AgentFailure.service();
    }

    public TokenService.Verified resolve(String app, String method, HttpServletRequest request)
    {
        binding(app);
        if (method == null || !METHODS.contains(method)) throw AgentFailure.invalid();
        Credential credential;
        try
        {
            credential = Credential.select(request, sessions, false, method);
        }
        catch (ServiceException error)
        {
            if (error.getErrorCode() == CommonErrorCode.FORBIDDEN) throw AgentFailure.origin();
            if (error.getErrorCode() == CommonErrorCode.UNAUTHORIZED) throw AgentFailure.expired();
            throw AgentFailure.invalid();
        }
        var origins = Collections.list(request.getHeaders("Origin"));
        if (origins.size() > 1 || !origins.isEmpty() && !sessions.webOrigins().contains(origins.get(0)))
            throw AgentFailure.origin();
        var result = tokens.resolveLogin(credential);
        if (result == null) throw AgentFailure.expired();
        return result;
    }

    @Override
    public LoginUser current(String application, String member, String reference)
    {
        binding(application);
        if (member == null || member.isBlank() || reference == null || reference.isBlank()) throw AgentFailure.invalid();
        LoginUser user = tokens.recheck(member, reference);
        if (user == null) throw AgentFailure.expired();
        return user;
    }
}
