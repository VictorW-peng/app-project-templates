package com.app.core.config.properties;

import java.net.URI;
import java.util.List;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

@ConfigurationProperties("app.session")
public record SessionProperties(String application, String environment, List<String> webOrigins,
        @DefaultValue("/api") String cookiePath, @DefaultValue("true") boolean cookiePersistent)
{
    public SessionProperties
    {
        if (!application.matches("[a-zA-Z0-9_-]+") || !List.of("local", "test", "production").contains(environment)
                || !cookiePath.matches("(/[A-Za-z0-9_~-][A-Za-z0-9._~-]*)*/api")
                || webOrigins == null || webOrigins.isEmpty())
            throw new IllegalArgumentException("Invalid session settings");
        for (String value : webOrigins)
        {
            URI uri = URI.create(value);
            if (uri.getHost() == null || uri.getUserInfo() != null || uri.getQuery() != null
                    || uri.getFragment() != null || !uri.getPath().isEmpty() || uri.getPort() > 65535
                    || uri.getPort() == 0 || value.endsWith(":")
                    || !("https".equals(uri.getScheme()) || (!"production".equals(environment) && "http".equals(uri.getScheme()))))
                throw new IllegalArgumentException("Invalid AUTH_WEB_ORIGINS");
        }
    }

    public String cookieName()
    {
        return "app_session_" + application + "_" + environment;
    }

    public String cookie(String token, long seconds)
    {
        var cookie = org.springframework.http.ResponseCookie.from(cookieName(), token)
                .httpOnly(true).secure(environment.equals("production")).sameSite("Lax").path(cookiePath);
        if (cookiePersistent || seconds == 0) cookie.maxAge(seconds);
        return cookie.build().toString();
    }
}
