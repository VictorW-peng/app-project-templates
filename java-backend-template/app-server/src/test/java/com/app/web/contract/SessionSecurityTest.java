package com.app.web.contract;

import java.time.Clock;
import java.time.Instant;
import java.util.*;
import jakarta.servlet.Filter;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import com.app.common.core.cache.CacheService;
import com.app.common.core.domain.entity.SysUser;
import com.app.common.core.domain.model.LoginUser;
import com.app.common.core.service.AccessAudit;
import com.app.common.core.service.UserDirectory;
import com.app.common.utils.SecurityUtils;
import com.app.common.utils.ip.IpUtils;
import com.app.common.utils.spring.SpringUtils;
import com.app.core.config.SecurityConfig;
import com.app.core.config.properties.PermitAllUrlProperties;
import com.app.core.config.properties.SessionProperties;
import com.app.core.security.filter.JwtAuthenticationTokenFilter;
import com.app.core.security.handle.AuthenticationEntryPointImpl;
import com.app.core.security.handle.LogoutSuccessHandlerImpl;
import com.app.core.web.exception.GlobalExceptionHandler;
import com.app.core.web.filter.RequestIdFilter;
import com.app.core.web.service.*;
import com.app.system.mapper.SysLogininforMapper;
import com.app.system.mapper.SysUserMapper;
import com.app.system.service.impl.AccessAuditImpl;
import com.app.system.service.AccessManagement;
import com.app.web.controller.auth.*;
import com.fasterxml.jackson.databind.ObjectMapper;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(classes = SessionSecurityTest.Web.class, properties = {
        "AUTH_LOGIN_MODE=local", "XJ_ENTRY_ENABLED=false", "AGENT_BRIDGE_ENABLED=false",
        "AUTH_WEB_ORIGINS=http://localhost:15010", "TOKEN_SECRET=${random.uuid}", "logging.file.name=",
        "management.endpoint.health.validate-group-membership=false", "springdoc.api-docs.enabled=false",
        "springdoc.swagger-ui.enabled=false"})
class SessionSecurityTest
{
    @Configuration(proxyBeanMethods = false)
    @EnableAutoConfiguration(exclude = {DataSourceAutoConfiguration.class,
            com.alibaba.druid.spring.boot4.autoconfigure.DruidDataSourceAutoConfigure.class})
    @Import({com.app.web.controller.admin.XinjingIdentityController.class,
            com.app.web.controller.auth.XinjingEntryController.class, com.app.core.web.service.XinjingTicketVerifier.class,
            com.app.web.controller.internal.AgentAccessController.class,
            com.app.web.controller.internal.AgentAccessAdvice.class,
            com.app.business.example.controller.InternalToolingController.class, SecurityConfig.class, JwtAuthenticationTokenFilter.class, AuthenticationEntryPointImpl.class,
            LogoutSuccessHandlerImpl.class, PermitAllUrlProperties.class, SysLoginService.class, SysPasswordService.class,
            TokenService.class, PermissionService.class, UserDetailsServiceImpl.class, SpringUtils.class,
            AuthController.class, AuthControllerAdvice.class, GlobalExceptionHandler.class,
            com.app.web.config.RequestJsonConfiguration.class, com.app.web.controller.admin.AccessController.class,
            com.app.business.example.controller.ExampleController.class, com.app.business.example.service.ExampleService.class})
    static class Web {}

    @MockitoBean Clock clock;
    @MockitoBean AccessManagement access;
    @MockitoBean AccessAudit audit;
    @MockitoBean UserDirectory directory;
    @MockitoBean CacheService cache;
    @Autowired WebApplicationContext context;
    @Autowired SessionProperties sessions;
    private MockMvc mvc;
    private final Map<String, Object> entries = new HashMap<>();
    private static final Instant START = Instant.ofEpochSecond(1800000000L);
    private static final String ORIGIN = "http://localhost:15010";
    private static final String CLIENT = "X-App-Client";
    private static final String AUTH = "Authorization";
    private static final String EXAMPLE = "business:example:query";
    private static final String BODY = "{\"username\":\"reader\",\"password\":\"test-password\"}";
    private final SysUser user = new SysUser();

    @BeforeEach
    void setup()
    {
        mvc = MockMvcBuilders.webAppContextSetup(context)
                .addFilters(new RequestIdFilter(), context.getBean("springSecurityFilterChain", Filter.class)).build();
        when(clock.instant()).thenReturn(START);
        user.setUserId(8L);
        user.setUserName("reader");
        user.setStatus("0");
        user.setDelFlag("0");
        user.setRoles(List.of());
        user.setPassword(SecurityUtils.encryptPassword("test-password"));
        when(directory.findUserByUsername("reader")).thenReturn(user);
        grant(EXAMPLE);
        when(cache.setIfAbsent(anyString(), any(), anyLong(), any())).thenAnswer(call ->
                entries.putIfAbsent(call.getArgument(0), call.getArgument(1)) == null);
        when(cache.getCacheObject(anyString())).thenAnswer(call -> entries.get(call.getArgument(0)));
        when(cache.deleteObject(anyString())).thenAnswer(call -> entries.remove(call.getArgument(0)) != null);
    }

    private void grant(String... permissions)
    {
        when(directory.current(8, 0)).thenReturn(Optional.of(new LoginUser(8L, null, user, Set.of(permissions))));
    }

    private Cookie browser() throws Exception
    {
        var response = mvc.perform(post("/auth/login").header(CLIENT, "browser").header("Origin", ORIGIN)
                        .contentType("application/json").content(BODY))
                .andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.access_token").doesNotExist()).andExpect(jsonPath("$.token_type").doesNotExist())
                .andReturn().getResponse();
        assertThat(response.getHeader("Set-Cookie")).contains("HttpOnly", "SameSite=Lax", "Path=/api", "Max-Age=")
                .doesNotContain("Domain=");
        return response.getCookie(sessions.cookieName());
    }

    private String api() throws Exception
    {
        var response = mvc.perform(post("/auth/login").contentType("application/json").content(BODY))
                .andExpect(status().isOk()).andExpect(header().doesNotExist("Set-Cookie"))
                .andExpect(jsonPath("$.token_type").value("Bearer")).andReturn().getResponse();
        return "Bearer " + new ObjectMapper().readTree(response.getContentAsByteArray()).get("access_token").asText();
    }

    @Test
    void ordinaryProjectHasNoInternalServiceRoute() throws Exception
    {
        mvc.perform(post("/internal/agent/v1/resolve").contentType("application/json").content("{}"))
                .andExpect(status().isNotFound());
        verifyNoInteractions(directory, cache);
    }

    @Test
    void loginChannelsHaveExactFields() throws Exception
    {
        for (boolean web : List.of(true, false))
        {
            var request = post("/auth/login").contentType("application/json").content(BODY);
            if (web) request.header(CLIENT, "browser").header("Origin", ORIGIN);
            var response = mvc.perform(request).andExpect(status().isOk()).andReturn().getResponse();
            var body = new ObjectMapper().readTree(response.getContentAsByteArray());
            assertThat(body.properties()).extracting(Map.Entry::getKey).containsExactlyInAnyOrderElementsOf(web
                    ? List.of("user", "expires_in") : List.of("user", "expires_in", "access_token", "token_type"));
            assertThat(response.getCookie(sessions.cookieName()) != null).isEqualTo(web);
        }
    }

    @Test
    void removedEndpointIsNotPublic() throws Exception
    {
        mvc.perform(get("/auth/captcha")).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("unauthenticated"));
        verifyNoInteractions(directory, cache);
    }

    @Test
    void rejectsLegacyAndUnknownLoginFieldsBeforeAuthentication() throws Exception
    {
        for (String key : List.of("captcha", "captcha_id", "extra", "username"))
            mvc.perform(post("/auth/login").contentType("application/json")
                    .content(BODY.replace("}", ",\"" + key + "\":\"unused\"}")))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.error.code").value("invalid_request"))
                    .andExpect(header().doesNotExist("Set-Cookie"));
        verifyNoInteractions(directory, cache);
        verify(audit, times(4)).rejected(null, "login", null, 400);
    }

    @Test
    void repeatedFailuresStillLockLogin() throws Exception
    {
        doReturn(Integer.MAX_VALUE).when(cache).getCacheObject(startsWith(com.app.common.constant.CacheConstants.PWD_ERR_CNT_KEY));
        mvc.perform(post("/auth/login").contentType("application/json").content(BODY))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.error.code").value("account_locked"));
        assertThat(entries).isEmpty();
        verify(audit).rejected(null, "login", null, 403);
    }

    @Test
    void loginDenylistUsesTheRemoteAddressDespiteForwardingHeaders() throws Exception
    {
        when(directory.loginIpDenylist()).thenReturn("192.0.2.1 ; 127.0.0.1 ; 198.51.100.* ");
        for (String peer : List.of("::1", "0:0:0:0:0:0:0:1", "198.51.100.5"))
            mvc.perform(post("/auth/login").with(request -> { request.setRemoteAddr(peer); return request; })
                    .header("X-Forwarded-For", "203.0.113.1").header("Proxy-Client-IP", "203.0.113.2")
                    .header("WL-Proxy-Client-IP", "203.0.113.3").header("X-Real-IP", "203.0.113.4")
                    .contentType("application/json").content(BODY))
                    .andExpect(status().isForbidden()).andExpect(jsonPath("$.error.code").value("account_locked"));
        verify(directory, never()).findUserByUsername(anyString());
        assertThat(IpUtils.getMultistageReverseProxyIp(" unknown , 192.0.2.2 , 192.0.2.3 ")).isEqualTo("192.0.2.2");
    }

    @Test
    void suppliedOriginsMustBeUniqueAndTrustedEvenForReadsAndBearer() throws Exception
    {
        Cookie cookie = browser();
        String bearer = api();
        mvc.perform(get("/auth/me").cookie(cookie).header("Origin", "null"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.error.code").value("permission_denied"));
        mvc.perform(get("/business/example").header(AUTH, bearer).header("Origin", ORIGIN, ORIGIN))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.errorCode").value("AUTH.FORBIDDEN"));
        mvc.perform(post("/auth/logout").header(AUTH, bearer).header("Origin", "https://other.invalid"))
                .andExpect(status().isForbidden()).andExpect(jsonPath("$.error.code").value("permission_denied"));
        mvc.perform(get("/auth/me").header(AUTH, bearer).header("Origin", ORIGIN)).andExpect(status().isOk());
    }

    @Test
    void currentPermissionsAndVersionApplyWithoutMe() throws Exception
    {
        mvc.perform(get("/business/example")).andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.errorCode").value("AUTH.UNAUTHORIZED"));
        Cookie a = browser();
        String bearer = api();
        mvc.perform(get("/business/example").cookie(a)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.items.length()").value(3));
        mvc.perform(get("/admin/members").header(AUTH, bearer)).andExpect(status().isForbidden())
                .andExpect(jsonPath("$.errorCode").value("AUTH.FORBIDDEN"));
        grant();
        mvc.perform(get("/business/example").header(AUTH, bearer)).andExpect(status().isForbidden());
        verify(audit).rejected(8L, EXAMPLE, null, 403);
        grant(EXAMPLE);
        mvc.perform(get("/business/example").header(AUTH, bearer)).andExpect(status().isOk());
        when(directory.current(8, 0)).thenReturn(Optional.empty());
        mvc.perform(get("/auth/me").cookie(a)).andExpect(status().isUnauthorized());
        mvc.perform(get("/auth/me").header(AUTH, bearer)).andExpect(status().isUnauthorized());
        verifyNoInteractions(access);
    }

    @Test
    void logoutIsolationAndFailures() throws Exception
    {
        Cookie a = browser();
        Cookie b = browser();
        String bearer = api();
        mvc.perform(post("/auth/logout")).andExpect(status().isUnauthorized());
        mvc.perform(post("/logout")).andExpect(status().isUnauthorized());
        mvc.perform(get("/auth/login")).andExpect(status().isUnauthorized());
        mvc.perform(post("/auth/logout").cookie(a).header(CLIENT, "browser").header("Origin", ORIGIN))
                .andExpect(status().isNoContent()).andExpect(cookie().maxAge(sessions.cookieName(), 0));
        mvc.perform(get("/auth/me").cookie(a)).andExpect(status().isUnauthorized());
        mvc.perform(get("/auth/me").cookie(b)).andExpect(status().isOk()).andExpect(header().doesNotExist("Set-Cookie"));
        mvc.perform(get("/auth/me").header(AUTH, bearer)).andExpect(status().isOk());
        mvc.perform(post("/auth/logout").header(AUTH, bearer)).andExpect(status().isNoContent());
        mvc.perform(post("/auth/logout").header(AUTH, bearer)).andExpect(status().isNoContent());
        doThrow(new IllegalStateException("sensitive")).when(cache).deleteObject(anyString());
        mvc.perform(post("/auth/logout").cookie(b).header(CLIENT, "browser").header("Origin", ORIGIN))
                .andExpect(status().isInternalServerError()).andExpect(header().doesNotExist("Set-Cookie"))
                .andExpect(jsonPath("$.error.code").value("internal_error"));
        mvc.perform(get("/auth/me").cookie(b)).andExpect(status().isOk());
    }

    @Test
    void refusesMixedAndCrossSiteBeforeSideEffects() throws Exception
    {
        Cookie a = browser();
        String bearer = api();
        for (String origin : List.of("null", "*", "https://localhost:15010", ORIGIN + ".invalid"))
            mvc.perform(post("/auth/logout").cookie(a).header(CLIENT, "browser").header("Origin", origin)
                    .header("X-Forwarded-Host", "localhost:15010")).andExpect(status().isForbidden());
        mvc.perform(post("/auth/login").header("Origin", ORIGIN).contentType("application/json").content(BODY))
                .andExpect(status().isForbidden());
        mvc.perform(put("/auth/password").cookie(a).header(CLIENT, "browser")).andExpect(status().isForbidden());
        mvc.perform(post("/admin/members").cookie(a).header("Origin", ORIGIN)).andExpect(status().isForbidden());
        mvc.perform(post("/auth/logout").cookie(a).header(AUTH, bearer)).andExpect(status().isBadRequest());
        mvc.perform(post("/auth/login").header(AUTH, bearer).contentType("application/json").content(BODY))
                .andExpect(status().isBadRequest());
        mvc.perform(post("/auth/logout").cookie(a).header(CLIENT, "browser").header("Origin", ORIGIN, ORIGIN))
                .andExpect(status().isForbidden());
        mvc.perform(options("/auth/login").header("Origin", "https://other.example")
                .header("Access-Control-Request-Method", "POST"))
                .andExpect(header().doesNotExist("Access-Control-Allow-Origin"));
        mvc.perform(get("/auth/me").cookie(a, a)).andExpect(status().isBadRequest());
        mvc.perform(get("/auth/me").header(AUTH, bearer, bearer)).andExpect(status().isBadRequest());
        mvc.perform(get("/auth/me").header(CLIENT, "browser").header(AUTH, bearer)).andExpect(status().isBadRequest());
        mvc.perform(get("/auth/me").header(AUTH, "Bearer " + a.getValue())).andExpect(status().isUnauthorized());
        mvc.perform(post("/auth/logout").header(AUTH, "Bearer " + a.getValue())).andExpect(status().isNoContent());
        mvc.perform(get("/auth/me").cookie(a)).andExpect(status().isOk());
        assertThat(entries).hasSize(2);
        verifyNoInteractions(access);
    }

    @Test
    void managementValidationAndErrorCodes() throws Exception
    {
        grant("system:user:status", "system:user:list");
        String bearer = api();
        mvc.perform(get("/admin/members").header(AUTH, bearer).param("pageSize", "101")).andExpect(status().isBadRequest());
        for (String body : List.of("{}", "{\"enabled\":\"true\"}", "{\"enabled\":true,\"extra\":0}"))
            mvc.perform(put("/admin/members/8/status").header(AUTH, bearer).contentType("application/json").content(body))
                    .andExpect(status().isBadRequest()).andExpect(jsonPath("$.errorCode").value("COMMON.INVALID_ARGUMENT"));
        verifyNoInteractions(access);
        when(access.setStatus(8, false)).thenThrow(new org.springframework.dao.DuplicateKeyException("sensitive"));
        mvc.perform(put("/admin/members/8/status").header(AUTH, bearer).contentType("application/json")
                .content("{\"enabled\":false}")).andExpect(status().isConflict()).andExpect(jsonPath("$.code").value(409))
                .andExpect(content().string(org.hamcrest.Matchers.not(org.hamcrest.Matchers.containsString("sensitive"))));
    }

    @Test
    void disabledCredentialsNeverSignIn() throws Exception
    {
        user.setStatus("1");
        mvc.perform(post("/auth/login").contentType("application/json").content(BODY))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.error.code").value("invalid_credentials"));
        assertThat(entries).isEmpty();
        verify(audit, never()).signedIn(anyLong(), anyLong(), any(), anyLong());
    }

    @ParameterizedTest
    @ValueSource(booleans = {false, true})
    void switchingMembersLinksRevocationToTheActualLoginResult(boolean fail) throws Exception
    {
        Cookie old = browser();
        var next = new SysUser();
        next.setUserId(9L);
        next.setUserName("second");
        next.setPassword(user.getPassword());
        next.setRoles(List.of());
        next.setStatus("0");
        next.setDelFlag("0");
        when(directory.findUserByUsername("second")).thenReturn(next);
        when(directory.current(9, 0)).thenReturn(Optional.of(new LoginUser(9L, null, next, Set.of())));
        var events = mock(SysLogininforMapper.class);
        var users = mock(SysUserMapper.class);
        when(users.confirmLogin(eq(9L), eq(0L), any())).thenReturn(1);
        var record = org.mockito.AdditionalAnswers.delegatesTo(new AccessAuditImpl(events, users, clock, "orders"));
        doAnswer(record).when(audit).signedOut(any());
        doAnswer(record).when(audit).signedIn(anyLong(), anyLong(), any(), anyLong());
        doAnswer(record).when(audit).rejected(any(), any(), any(), anyInt());
        if (fail) doThrow(new IllegalStateException()).when(cache).setIfAbsent(anyString(), any(), anyLong(), any());

        mvc.perform(post("/auth/login").cookie(old).header(CLIENT, "browser").header("Origin", ORIGIN)
                        .header("X-Request-ID", "switch-1").contentType("application/json").content(BODY.replace("reader", "second")))
                .andExpect(status().is(fail ? 500 : 200));
        var order = inOrder(events);
        order.verify(events).sessionEvent("8", "0", "logout app=orders request=switch-1 status=204");
        order.verify(events).sessionEvent("9", fail ? "1" : "0", "login app=orders request=switch-1 status=" + (fail ? 500 : 200));
        verifyNoMoreInteractions(events);
        mvc.perform(get("/auth/me").cookie(old)).andExpect(status().isUnauthorized());
        assertThat(entries).hasSize(fail ? 0 : 1);
    }

    @Test
    void concurrentDeletionAndMissingSessionDoNotInventRevocations() throws Exception
    {
        Cookie old = browser();
        mvc.perform(post("/auth/login").cookie(old).header(CLIENT, "browser").header("Origin", ORIGIN)
                .contentType("application/json").content(BODY.replace("test-password", "wrong-password")))
                .andExpect(status().isUnauthorized());
        verify(audit).rejected(null, "login", null, 401);
        mvc.perform(get("/auth/me").cookie(old)).andExpect(status().isOk());
        doAnswer(call -> {
            entries.remove(call.getArgument(0));
            return false;
        }).when(cache).deleteObject(anyString());
        when(cache.hasKey(anyString())).thenReturn(false);
        for (int i = 0; i < 2; i++)
            mvc.perform(post("/auth/login").cookie(old).header(CLIENT, "browser").header("Origin", ORIGIN)
                    .contentType("application/json").content(BODY)).andExpect(status().isOk());
        verify(audit, never()).signedOut(any());
    }

    @Test
    void slowLoginAuditReducesCookieAndBodyLifetimeAndNeverReturnsExpiredSession() throws Exception
    {
        doAnswer(call -> {
            when(clock.instant()).thenReturn(START.plusSeconds(15));
            return null;
        }).when(audit).signedIn(anyLong(), anyLong(), any(), anyLong());
        mvc.perform(post("/auth/login").header(CLIENT, "browser").header("Origin", ORIGIN)
                .contentType("application/json").content(BODY)).andExpect(status().isOk())
                .andExpect(cookie().maxAge(sessions.cookieName(), 259185)).andExpect(jsonPath("$.expires_in").value(259185));
        doAnswer(call -> {
            when(clock.instant()).thenReturn(START.plusSeconds(15 + 259200));
            return null;
        }).when(audit).signedIn(anyLong(), anyLong(), any(), anyLong());
        mvc.perform(post("/auth/login").header(CLIENT, "browser").header("Origin", ORIGIN)
                .contentType("application/json").content(BODY)).andExpect(status().isUnauthorized())
                .andExpect(header().doesNotExist("Set-Cookie"));
    }

    @Test
    void rejectedManagementTargetCoversPositiveLongRange() throws Exception
    {
        grant("system:user:status");
        String bearer = api();
        when(access.setStatus(Long.MAX_VALUE, false)).thenThrow(
                new com.app.common.exception.ServiceException(com.app.common.error.CommonErrorCode.NOT_FOUND));
        mvc.perform(put("/admin/members/9223372036854775807/status").header(AUTH, bearer)
                .contentType("application/json").content("{\"enabled\":false}")).andExpect(status().isNotFound());
        verify(audit).rejected(8L, "system:user:status", Long.MAX_VALUE, 404);
        mvc.perform(put("/admin/members/9223372036854775808/status").header(AUTH, bearer)
                .contentType("application/json").content("{\"enabled\":false}")).andExpect(status().isBadRequest());
        verify(audit).rejected(8L, "system:user:status", null, 400);
    }

    @Test
    void replacementRevokesOldBrowserAndIssueFailureIsNeverSuccessful() throws Exception
    {
        Cookie old = browser();
        var result = mvc.perform(post("/auth/login").cookie(old).header(CLIENT, "browser").header("Origin", ORIGIN)
                        .contentType("application/json").content(BODY))
                .andExpect(status().isOk()).andReturn().getResponse();
        mvc.perform(get("/auth/me").cookie(old)).andExpect(status().isUnauthorized());
        mvc.perform(get("/auth/me").cookie(result.getCookie(sessions.cookieName()))).andExpect(status().isOk());
        doThrow(new IllegalStateException("sensitive")).when(cache).setIfAbsent(anyString(), any(), anyLong(), any());
        mvc.perform(post("/auth/login").contentType("application/json").content(BODY))
                .andExpect(status().isInternalServerError()).andExpect(jsonPath("$.error.code").value("internal_error"));
        verify(audit, times(2)).signedIn(eq(8L), eq(0L), any(), anyLong());
        assertThat(entries).hasSize(1);
    }

    @Test
    void wrongPasswordAndPermissionStoreFailure() throws Exception
    {
        mvc.perform(post("/auth/login").contentType("application/json").content(BODY.replace("test-password", "wrong-password")))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.error.code").value("invalid_credentials"));
        String bearer = api();
        when(directory.current(8, 0)).thenThrow(new IllegalStateException("sensitive"));
        mvc.perform(get("/business/example").header(AUTH, bearer)).andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.errorCode").value("SYSTEM.INTERNAL_ERROR"));
        mvc.perform(get("/auth/me").header(AUTH, bearer)).andExpect(status().isInternalServerError())
                .andExpect(jsonPath("$.error.code").value("internal_error"));
    }

    @Test
    void distinctManagersCanOnlyUseTheirOwnActions() throws Exception
    {
        grant("system:user:list", "system:user:add");
        String bearer = api();
        when(access.options(1, 10)).thenReturn(new AccessManagement.Page<>(List.of(), 0));
        mvc.perform(get("/admin/members/role-options").header(AUTH, bearer)).andExpect(status().isOk())
                .andExpect(jsonPath("$.total").value(0)).andExpect(jsonPath("$.rows").isArray());
        mvc.perform(get("/admin/permissions").header(AUTH, bearer)).andExpect(status().isForbidden());
        grant("system:role:list", "system:role:add");
        when(access.permissions()).thenReturn(List.of(new AccessManagement.GrantOption(EXAMPLE, "查看示例业务")));
        mvc.perform(get("/admin/permissions").header(AUTH, bearer)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data[0].label").value("查看示例业务"));
        mvc.perform(post("/admin/members").header(AUTH, bearer).contentType("application/json")
                        .content("{\"username\":\"user\",\"display_name\":\"成员\",\"password\":\"test-password\",\"role_ids\":[100]}"))
                .andExpect(status().isForbidden());
        verify(access, never()).createMember(any(), any(), any(), any());
    }

    @Test
    void staleVersionAtFinalLoginCheckDeletesIssuedSession() throws Exception
    {
        doThrow(new com.app.common.exception.user.UserPasswordNotMatchException())
                .when(audit).signedIn(eq(8L), eq(0L), any(), anyLong());
        mvc.perform(post("/auth/login").header(CLIENT, "browser").header("Origin", ORIGIN)
                        .contentType("application/json").content(BODY))
                .andExpect(status().isUnauthorized()).andExpect(header().doesNotExist("Set-Cookie"))
                .andExpect(jsonPath("$.error.code").value("invalid_credentials"));
        assertThat(entries).isEmpty();
        verify(audit).rejected(8L, "login", null, 401);
    }

    @Test
    void localModeDoesNotRegisterXinjingOperations() throws Exception
    {
        assertThat(context.getBeansOfType(com.app.web.controller.auth.XinjingEntryController.class)).isEmpty();
        assertThat(context.getBeansOfType(com.app.web.controller.admin.XinjingIdentityController.class)).isEmpty();
        mvc.perform(get("/xinjing/entry").param("xj_token", "invalid"))
                .andExpect(status().isUnauthorized()).andExpect(header().doesNotExist("Set-Cookie"));
    }
}
