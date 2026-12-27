package com.app.core.web.service;

import java.time.Clock;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import com.app.common.core.cache.CacheService;
import com.app.common.core.domain.entity.SysUser;
import com.app.common.core.domain.model.LoginUser;
import com.app.common.core.service.AccessAudit;
import com.app.common.core.service.UserDirectory;
import com.app.common.exception.user.UserPasswordNotMatchException;
import com.app.core.config.FastJson2JsonRedisSerializer;
import com.app.core.config.properties.SessionProperties;
import com.app.core.security.filter.Credential;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class TokenServiceTest
{
    private final CacheService cache = mock(CacheService.class);
    private final Clock clock = mock(Clock.class);
    private final AccessAudit audit = mock(AccessAudit.class);
    private final UserDirectory directory = mock(UserDirectory.class);
    private final FastJson2JsonRedisSerializer<Object> codec = new FastJson2JsonRedisSerializer<>(Object.class);
    private final Map<String, byte[]> entries = new HashMap<>();
    private final SessionProperties settings = new SessionProperties("orders", "test",
            List.of("http://localhost:15010"), "/orders/api", false);
    private final String secret = UUID.randomUUID().toString();
    private final TokenService tokens = new TokenService(cache, directory, audit, settings, clock, secret, 4320);
    private final LoginUser login = new LoginUser(8L, null, new SysUser(), Set.of("business:example:query"));

    private void advance(long seconds)
    {
        when(clock.instant()).thenReturn(Instant.ofEpochSecond(1800000000L + seconds));
    }

    @BeforeEach
    void setup()
    {
        advance(0);
        login.getUser().setSessionVersion(7);
        when(directory.current(8, 7)).thenReturn(Optional.of(login));
        when(cache.setIfAbsent(anyString(), any(), anyLong(), any())).thenAnswer(call ->
                entries.putIfAbsent(call.getArgument(0), codec.serialize(call.getArgument(1))) == null);
        when(cache.getCacheObject(anyString())).thenAnswer(call -> codec.deserialize(entries.get(call.getArgument(0))));
        when(cache.deleteObject(anyString())).thenAnswer(call -> entries.remove(call.getArgument(0)) != null);
    }

    @Test
    void referenceUsesExactMemberApplicationEnvironmentAndAbsoluteExpiry()
    {
        var credential = new Credential(true, tokens.issue(login, new Credential(true, null)).token());
        String ref = tokens.resolveLogin(credential).reference();
        assertThat(tokens.recheck("9", ref)).isNull();
        assertThat(tokens.recheck("8", credential.token())).isNull();
        for (var other : List.of(
                new SessionProperties("other", "test", List.of("http://localhost"), "/api", true),
                new SessionProperties("orders", "local", List.of("http://localhost"), "/api", true)))
        {
            var isolated = new TokenService(cache, directory, audit, other, clock, secret, 4320);
            assertThat(isolated.recheck("8", ref)).isNull();
            assertThat(isolated.resolveLogin(credential)).isNull();
        }
        advance(259199);
        assertThat(tokens.recheck("8", ref)).isNotNull();
        advance(259200);
        assertThat(tokens.recheck("8", ref)).isNull();
        verify(cache).setIfAbsent(anyString(), any(), eq(259200L), eq(TimeUnit.SECONDS));
    }

    @Test
    void absoluteExpiryAndReadOnlyLookup()
    {
        for (boolean browser : List.of(true, false))
        {
            advance(0);
            var credential = new Credential(browser, tokens.issue(login, new Credential(browser, null)).token());
            assertThat(tokens.resolve(new Credential(!browser, credential.token()))).isNull();
            for (long remaining : List.of(3600L, 1199L, 1L))
            {
                advance(259200 - remaining);
                assertThat(tokens.remaining(tokens.resolve(credential))).isEqualTo(remaining);
            }
            advance(259200);
            assertThat(tokens.resolve(credential)).isNull();
        }
        verify(cache, times(2)).setIfAbsent(anyString(), any(), eq(259200L), eq(TimeUnit.SECONDS));
        entries.values().forEach(bytes -> assertThat(new String(bytes)).doesNotContain("password", "permissions", "business:"));
    }

    @Test
    void concurrentDeleteDoesNotReturnAnotherRequestsRevocation()
    {
        var old = new Credential(true, tokens.issue(login, new Credential(true, null)).token());
        doReturn(false).when(cache).deleteObject(anyString());
        when(cache.hasKey(anyString())).thenReturn(false);
        assertThat(tokens.revoke(old)).isNull();
    }

    @Test
    void revokedLoginCannotBeRestoredByInFlightRequests()
    {
        var a = new Credential(true, tokens.issue(login, new Credential(true, null)).token());
        var b = new Credential(false, tokens.issue(login, new Credential(false, null)).token());
        var pending = tokens.resolve(a);
        tokens.revoke(a);
        tokens.remaining(pending);
        assertThat(tokens.resolve(a)).isNull();
        assertThat(tokens.resolve(b)).isNotNull();
        when(directory.current(8, 7)).thenReturn(Optional.empty());
        assertThat(tokens.resolve(b)).isNull();
        assertThatThrownBy(() -> tokens.issue(login, new Credential(false, null)))
                .isInstanceOf(UserPasswordNotMatchException.class);
    }

    @Test
    void bridgeOnlyEnablesWithAnIndependentSecretAndBinding()
    {
        assertThatCode(() -> new AgentBridge(false, "", "", secret, tokens, settings)).doesNotThrowAnyException();
        for (String invalid : List.of("", "REPLACE_WITH_AGENT_BRIDGE_TOKEN", secret, "invalid,value"))
            assertThatThrownBy(() -> new AgentBridge(true, "orders", invalid, secret, tokens, settings))
                    .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new AgentBridge(true, "", UUID.randomUUID().toString(), secret, tokens, settings))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void newDurationOnlyChangesNewSessionsAndOriginSettingsFailClosed()
    {
        String old = tokens.issue(login, new Credential(true, null)).token();
        var shortLived = new TokenService(cache, directory, audit, settings, clock, secret, 3);
        var first = shortLived.issue(login, new Credential(true, null));
        assertThat(shortLived.remaining(first.user())).isEqualTo(180);
        advance(180);
        assertThat(shortLived.resolve(new Credential(true, first.token()))).isNull();
        assertThat(shortLived.remaining(shortLived.resolve(new Credential(true, old)))).isEqualTo(259020);
        assertThat(settings.cookie("opaque", 180)).doesNotContain("Max-Age", "Expires", "Domain=");
        var production = new SessionProperties("orders", "production", List.of("https://app.example"), "/api", true);
        assertThat(production.cookie("opaque", 180)).contains("Secure", "HttpOnly", "SameSite=Lax", "Max-Age=180");
        for (String origin : List.of("http://app.example", "*", "https://app.example/path", "null", "https://a@b"))
            assertThatThrownBy(() -> new SessionProperties("orders", "production", List.of(origin), "/api", true))
                    .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new SessionProperties("orders", "production", List.of(), "/api", true))
                .isInstanceOf(IllegalArgumentException.class);
        assertThatThrownBy(() -> new TokenService(cache, directory, audit, settings, clock, "unused", 0))
                .isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void anExceededVersionAtConfirmationAlsoDiscardsTheNewLogin()
    {
        var prior = new Credential(true, tokens.issue(login, new Credential(true, null)).token());
        var issued = tokens.issue(login, prior);
        doThrow(new UserPasswordNotMatchException()).when(audit).signedIn(anyLong(), anyLong(), any(), anyLong());
        assertThatThrownBy(() -> tokens.confirm(issued, true, "127.0.0.1")).isInstanceOf(UserPasswordNotMatchException.class);
        assertThat(tokens.resolve(prior)).isNull();
        assertThat(tokens.resolve(new Credential(true, issued.token()))).isNull();
    }

    @Test
    void disabledEntryDoesNotRelaxLocalEligibilityOrNeedAKey() throws Exception
    {
        var xj = new com.app.common.config.XinjingSettings("xinjing", "production", false, "", "", "", "",
                "pending", "", Set.of(8L));
        assertThat(new XinjingTicketVerifier(xj, clock).subject(new String[]{"unused"})).isNull();
        var member = new SysUser();
        member.setUserId(9L);
        member.setPassword("hash");
        assertThat(xj.permitsPassword(member)).isFalse();
        member.setUserId(8L);
        assertThat(xj.permitsPassword(member)).isTrue();
        member.setPassword(com.app.common.config.XinjingSettings.NO_PASSWORD);
        assertThat(xj.permitsPassword(member)).isFalse();
        assertThatThrownBy(() -> new com.app.common.config.XinjingSettings("xinjing", "production", true,
                "", "", "", "", "pending", "", Set.of())).isInstanceOf(IllegalArgumentException.class);
    }
}
