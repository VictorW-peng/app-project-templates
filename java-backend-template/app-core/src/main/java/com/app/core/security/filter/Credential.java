package com.app.core.security.filter;

import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import jakarta.servlet.http.Cookie;
import jakarta.servlet.http.HttpServletRequest;
import com.app.common.error.CommonErrorCode;
import com.app.common.exception.ServiceException;
import com.app.core.config.properties.SessionProperties;

/** 单次请求仅选一个渠道。校验在验签、缓存读写及退出之前完成。 */
public record Credential(boolean browser, String token)
{
    public static final String ATTRIBUTE = Credential.class.getName();
    public static final String VERIFIED_MEMBER = ATTRIBUTE + ".verifiedMember";

    @Override
    public String toString() { return browser ? "browser" : "api"; }

    public static Credential select(HttpServletRequest request, SessionProperties settings, boolean login)
    {
        return select(request, settings, login, request.getMethod());
    }

    public static boolean allowedOrigin(List<String> origins, SessionProperties settings)
    {
        return origins.isEmpty() || origins.size() == 1 && settings.webOrigins().contains(origins.get(0));
    }

    public static Credential select(HttpServletRequest request, SessionProperties settings, boolean login, String method)
    {
        var auth = Collections.list(request.getHeaders("Authorization"));
        var markers = Collections.list(request.getHeaders("X-App-Client"));
        var origins = Collections.list(request.getHeaders("Origin"));
        var cookies = request.getCookies() == null ? List.<Cookie>of() : Arrays.stream(request.getCookies())
                .filter(cookie -> settings.cookieName().equals(cookie.getName())).toList();
        if (auth.size() > 1 || cookies.size() > 1 || markers.size() > 1
                || (!auth.isEmpty() && (login || !markers.isEmpty() || !cookies.isEmpty() || auth.get(0).contains(","))))
            throw new ServiceException(CommonErrorCode.INVALID_ARGUMENT);

        boolean write = List.of("POST", "PUT", "PATCH", "DELETE").contains(method);
        boolean browser = !cookies.isEmpty() || !markers.isEmpty() || (login && !origins.isEmpty());
        if (!allowedOrigin(origins, settings)
                || write && browser && (!markers.equals(List.of("browser")) || origins.isEmpty()))
            throw new ServiceException(CommonErrorCode.FORBIDDEN);
        if (!auth.isEmpty())
        {
            if (!auth.get(0).matches("Bearer [A-Za-z0-9._~-]+"))
                throw new ServiceException(CommonErrorCode.UNAUTHORIZED);
            return new Credential(false, auth.get(0).substring(7));
        }
        return new Credential(browser, cookies.isEmpty() ? null : cookies.get(0).getValue());
    }
}
