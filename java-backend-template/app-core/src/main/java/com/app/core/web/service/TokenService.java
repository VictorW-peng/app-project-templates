package com.app.core.web.service;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;
import java.util.concurrent.TimeUnit;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import com.app.common.constant.CacheConstants;
import com.app.common.core.cache.CacheService;
import com.app.common.core.domain.model.LoginUser;
import com.app.common.core.service.AccessAudit;
import com.app.common.core.service.UserDirectory;
import com.app.common.exception.user.UserPasswordNotMatchException;
import com.app.core.config.properties.SessionProperties;
import com.app.core.security.filter.Credential;
import io.jsonwebtoken.*;

@Component
public class TokenService
{
    public record Session(long userId, long version, boolean browser, long issuedAt, long expiresAt) {}
    public record Issued(LoginUser user, String token)
    {
        @Override public String toString() { return "Issued"; }
    }

    private final CacheService cache;
    private final UserDirectory directory;
    private final AccessAudit audit;
    private final SessionProperties settings;
    private final Clock clock;
    private final byte[] secret;
    private final long lifetime;

    public TokenService(CacheService cache, UserDirectory directory, AccessAudit audit, SessionProperties settings, Clock clock,
            @Value("${token.secret}") String secret, @Value("${token.expireTime}") int minutes)
    {
        if (minutes < 1 || secret.isBlank() || secret.startsWith("REPLACE_WITH_"))
            throw new IllegalArgumentException("Invalid token configuration");
        this.cache = cache;
        this.directory = directory;
        this.audit = audit;
        this.settings = settings;
        this.clock = clock;
        this.secret = secret.getBytes(StandardCharsets.UTF_8);
        this.lifetime = minutes * 60L;
    }

    public Issued issue(LoginUser authenticated, Credential prior)
    {
        long version = authenticated.getUser().getSessionVersion();
        long userId = authenticated.getUserId();
        LoginUser user = directory.current(userId, version).orElseThrow(UserPasswordNotMatchException::new);
        // 换人先撤销、记账。后续签发失败也不能掩盖已完成的撤销。
        Long previous = revoke(prior);
        if (previous != null) audit.signedOut(previous);
        long now = clock.instant().getEpochSecond();
        Session session = new Session(userId, version, prior.browser(), now, now + lifetime);
        String id = UUID.randomUUID().toString();
        String token = Jwts.builder().setId(id).setIssuer(settings.application()).setAudience(settings.environment())
                .claim("browser", prior.browser()).setIssuedAt(Date.from(Instant.ofEpochSecond(now)))
                .setExpiration(Date.from(Instant.ofEpochSecond(session.expiresAt())))
                .signWith(SignatureAlgorithm.HS512, secret).compact();
        long ttl = session.expiresAt() - clock.instant().getEpochSecond();
        if (ttl <= 0 || !cache.setIfAbsent(key(id), session, ttl, TimeUnit.SECONDS))
            throw new IllegalStateException("Session unavailable");
        attach(user, session);
        return new Issued(user, token);
    }

    /** 两个入口均在交付 Cookie 或 Bearer 前完成最终版本确认。 */
    public long confirm(Issued issued, boolean browser, String ip)
    {
        var user = issued.user();
        try
        {
            audit.signedIn(user.getUserId(), user.getUser().getSessionVersion(),
                    ip, user.getExpireTime());
            long remaining = remaining(user);
            if (remaining <= 0) throw new UserPasswordNotMatchException();
            return remaining;
        }
        catch (RuntimeException failure)
        {
            revoke(new Credential(browser, issued.token()));
            throw failure;
        }
    }

    public record Verified(LoginUser user, String reference)
    {
        @Override public String toString() { return "Verified"; }
    }

    public LoginUser resolve(Credential credential)
    {
        Verified verified = resolveLogin(credential);
        return verified == null ? null : verified.user();
    }

    public Verified resolveLogin(Credential credential)
    {
        Claims claims = verified(credential);
        if (claims == null) return null;
        Session session = cache.getCacheObject(key(claims.getId()));
        if (session == null || session.browser() != credential.browser()
                || session.expiresAt() != claims.getExpiration().toInstant().getEpochSecond()) return null;
        LoginUser user = current(session);
        return user == null ? null : new Verified(user, claims.getId());
    }

    public LoginUser recheck(String member, String reference)
    {
        if (reference == null || !reference.matches("[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}"))
            return null;
        Session session = cache.getCacheObject(key(reference));
        if (session == null || !Long.toString(session.userId()).equals(member)) return null;
        return current(session);
    }

    private LoginUser current(Session session)
    {
        if (session.expiresAt() <= clock.instant().getEpochSecond()) return null;
        LoginUser user = directory.current(session.userId(), session.version()).orElse(null);
        if (user == null || session.expiresAt() <= clock.instant().getEpochSecond()) return null;
        attach(user, session);
        return user;
    }

    public Long revoke(Credential credential)
    {
        Claims claims = verified(credential);
        if (claims == null) return null;
        String key = key(claims.getId());
        Session session = cache.getCacheObject(key);
        if (session == null || session.browser() != credential.browser()) return null;
        if (cache.deleteObject(key)) return session.userId();
        if (Boolean.FALSE.equals(cache.hasKey(key))) return null;
        throw new IllegalStateException("Session revocation failed");
    }

    public long remaining(LoginUser user)
    {
        return user.getExpireTime() / 1000 - clock.instant().getEpochSecond();
    }

    private void attach(LoginUser user, Session session)
    {
        user.setLoginTime(session.issuedAt() * 1000);
        user.setExpireTime(session.expiresAt() * 1000);
    }

    private String key(String id)
    {
        return CacheConstants.LOGIN_TOKEN_KEY + settings.application() + ":" + settings.environment() + ":" + id;
    }

    private Claims verified(Credential credential)
    {
        if (credential.token() == null || credential.token().isBlank()) return null;
        try
        {
            var signed = Jwts.parser().setSigningKey(secret).setClock(() -> Date.from(clock.instant()))
                    .requireIssuer(settings.application()).requireAudience(settings.environment())
                    .require("browser", credential.browser()).parseClaimsJws(credential.token());
            Claims claims = signed.getBody();
            if (!"HS512".equals(signed.getHeader().getAlgorithm()) || claims.getId() == null
                    || claims.getExpiration() == null || !claims.getExpiration().toInstant().isAfter(clock.instant())) return null;
            return claims;
        }
        catch (JwtException | IllegalArgumentException invalid)
        {
            return null;
        }
    }
}
