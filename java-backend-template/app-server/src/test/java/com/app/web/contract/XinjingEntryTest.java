package com.app.web.contract;

import java.nio.file.*;
import java.security.*;
import com.app.common.core.domain.entity.SysUser;
import com.app.common.core.domain.model.LoginUser;
import com.app.core.security.filter.Credential;
import com.app.core.web.service.TokenService;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import static org.assertj.core.api.Assertions.assertThat;
import java.time.*;
import java.util.*;
import jakarta.servlet.Filter;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.*;
import org.junit.jupiter.api.io.TempDir;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import com.app.common.core.cache.CacheService;
import com.app.common.core.service.*;
import com.app.core.config.properties.SessionProperties;
import com.app.core.web.filter.RequestIdFilter;
import com.app.system.service.AccessManagement;
import com.app.system.service.impl.AccessManagementImpl;
import com.app.system.mapper.*;
import com.app.common.error.CommonErrorCode;
import com.app.common.exception.ServiceException;
import io.jsonwebtoken.Jwts;
import io.jsonwebtoken.SignatureAlgorithm;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(classes = SessionSecurityTest.Web.class, properties = {
        "AUTH_WEB_ORIGINS=http://localhost:15010", "TOKEN_SECRET=${random.uuid}", "logging.file.name=",
        "AUTH_LOGIN_MODE=xinjing", "XJ_ENTRY_ENABLED=true", "XJ_KID=test", "XJ_RESOURCE_CODE=tools",
        "app.xinjing.environment=test", "XJ_LOCAL_MEMBER_IDS=8", "XJ_AUDIENCE=tools-test", "AUTH_COOKIE_PATH=/tools/api", "AGENT_BRIDGE_ENABLED=false",
        "management.endpoint.health.validate-group-membership=false", "springdoc.api-docs.enabled=false",
        "springdoc.swagger-ui.enabled=false"})
class XinjingEntryTest
{
    static final String ENTRY = "/xinjing/entry";
    static final Instant NOW = Instant.ofEpochSecond(1800000000L);
    @TempDir static Path dir;
    static KeyPair keys;
    @MockitoBean Clock clock;
    @MockitoBean AccessManagement access;
    @MockitoBean AccessAudit audit;
    @MockitoBean UserDirectory directory;
    @MockitoBean CacheService cache;
    @Autowired WebApplicationContext context;
    @Autowired SessionProperties sessions;
    @Autowired TokenService tokens;
    final Map<String, Object> entries = new HashMap<>();
    MockMvc mvc;

    @DynamicPropertySource
    static void settings(DynamicPropertyRegistry registry) throws Exception
    {
        var generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        keys = generator.generateKeyPair();
        var file = Files.writeString(dir.resolve("key.pem"), "-----BEGIN PUBLIC KEY-----\n"
                + Base64.getEncoder().encodeToString(keys.getPublic().getEncoded()) + "\n-----END PUBLIC KEY-----");
        registry.add("XJ_PUBLIC_KEY_FILE", file::toString);
    }

    @BeforeEach
    void setup()
    {
        when(clock.instant()).thenReturn(NOW);
        Set<String> consumed = new HashSet<>();
        when(access.consumeTicket(anyString(), any())).thenAnswer(call -> consumed.add(call.getArgument(0)));
        when(cache.setIfAbsent(anyString(), any(), anyLong(), any())).thenAnswer(call ->
                entries.putIfAbsent(call.getArgument(0), call.getArgument(1)) == null);
        when(cache.getCacheObject(anyString())).thenAnswer(call -> entries.get(call.getArgument(0)));
        when(cache.deleteObject(anyString())).thenAnswer(call -> entries.remove(call.getArgument(0)) != null);
        mvc = MockMvcBuilders.webAppContextSetup(context)
                .addFilters(new RequestIdFilter(), context.getBean("springSecurityFilterChain", Filter.class)).build();
    }

    @Test
    void invalidEntryNeverReadsPreviousLogin() throws Exception
    {
        mvc.perform(get(ENTRY).param("xj_token", "invalid").cookie(new Cookie(sessions.cookieName(), "previous")))
                .andExpect(status().isSeeOther()).andExpect(header().string("Location", "/tools/login#xj-error"))
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(header().string("Referrer-Policy", "no-referrer"))
                .andExpect(header().doesNotExist("Set-Cookie")).andExpect(content().string(""));
        verifyNoInteractions(cache, directory);
    }

    private io.jsonwebtoken.JwtBuilder ticket()
    {
        return Jwts.builder().setHeaderParam("kid", "test").setHeaderParam("typ", "xj-app+jwt")
                .setSubject("issuer-subject").setIssuer("xinjing").setId(UUID.randomUUID().toString()).setAudience("tools-test")
                .claim("resource_code", "tools").setIssuedAt(Date.from(NOW)).setExpiration(Date.from(NOW.plusSeconds(60)))
                .signWith(SignatureAlgorithm.RS256, keys.getPrivate());
    }

    private LoginUser member(long id, String... permissions)
    {
        var user = new SysUser();
        user.setUserId(id);
        user.setUserName("reader" + id);
        user.setStatus("0");
        user.setDelFlag("0");
        user.setRoles(List.of());
        var principal = new LoginUser(id, null, user, Set.of(permissions));
        when(directory.findUserById(id)).thenReturn(Optional.of(user));
        when(directory.findEntryMember(id)).thenReturn(Optional.of(user));
        when(directory.current(id, 0)).thenReturn(Optional.of(principal));
        return principal;
    }

    private Cookie browser(LoginUser user)
    {
        return new Cookie(sessions.cookieName(), tokens.issue(user, new Credential(true, null)).token());
    }

    private void isolated(MockHttpServletRequestBuilder request, String reason) throws Exception
    {
        mvc.perform(request).andExpect(status().isSeeOther())
                .andExpect(header().string("Location", "/tools/login#xj-" + reason))
                .andExpect(header().string("Referrer-Policy", "no-referrer"))
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(header().doesNotExist("Set-Cookie")).andExpect(content().string(""));
    }

    @Test
    void rejectWrongClaimsAndNonNavigationsBeforeDirectoryLookup() throws Exception
    {
        String valid = ticket().compact();
        var other = KeyPairGenerator.getInstance("RSA").generateKeyPair();
        for (String invalid : List.of("", "x".repeat(8193), ticket().setId(" ").compact(),
                ticket().setId(" leading").compact(), ticket().setId("trailing ").compact(),
                ticket().setId("a\0b").compact(), ticket().setId("界".repeat(171)).compact(),
                ticket().setSubject("").compact(), ticket().setIssuer("other").compact(),
                ticket().setAudience("other").compact(), ticket().claim("resource_code", "other").compact(),
                ticket().setIssuedAt(Date.from(NOW.plusSeconds(1))).compact(), ticket().setExpiration(Date.from(NOW)).compact(),
                ticket().setExpiration(null).compact(), ticket().setIssuedAt(null).compact(),
                ticket().setHeaderParam("kid", "other").compact(), ticket().setHeaderParam("typ", "JWT").compact(),
                ticket().signWith(SignatureAlgorithm.RS512, keys.getPrivate()).compact(),
                ticket().signWith(SignatureAlgorithm.RS256, other.getPrivate()).compact()))
            isolated(get(ENTRY).param("xj_token", invalid), "error");
        isolated(get(ENTRY), "error");
        isolated(get(ENTRY).param("xj_token", valid, valid), "error");
        var duplicate = new Cookie(sessions.cookieName(), "unused");
        isolated(get(ENTRY).param("xj_token", valid).cookie(duplicate, duplicate), "error");
        for (var header : Map.of("Authorization", "Bearer unused", "Sec-Fetch-Dest", "image",
                "Sec-Fetch-Mode", "cors", "Sec-Purpose", "prefetch").entrySet())
            isolated(get(ENTRY).param("xj_token", valid).header(header.getKey(), header.getValue()), "error");
        for (String name : List.of("Sec-Purpose", "Purpose", "X-Moz"))
            isolated(get(ENTRY).param("xj_token", valid).header(name, "PrErEnDeR"), "error");
        isolated(get(ENTRY).param("xj_token", valid).header("Sec-Fetch-Mode", "navigate", "navigate"), "error");
        isolated(get(ENTRY).param("xj_token", valid).header("Sec-Fetch-Dest", "document", "document"), "error");
        mvc.perform(post(ENTRY)).andExpect(status().isNotFound());
        verifyNoInteractions(access, directory, cache);
    }

    @Test
    void replayCannotIssueOrReplaceASession() throws Exception
    {
        member(9L);
        when(access.visit("issuer-subject")).thenReturn(new AccessManagement.Visit(1, 9L));
        String jti = "界".repeat(170) + "ab";
        String token = ticket().setId(jti).compact();
        var response = mvc.perform(get(ENTRY).param("xj_token", token)).andExpect(status().isSeeOther())
                .andExpect(header().string("Location", "/tools/app#xj-entered"))
                .andExpect(header().exists("Set-Cookie")).andReturn().getResponse();
        isolated(get(ENTRY).param("xj_token", token).cookie(response.getCookie(sessions.cookieName())), "error");
        var order = inOrder(access);
        order.verify(access).consumeTicket(jti, NOW.plusSeconds(60));
        order.verify(access).visit("issuer-subject");
        order.verify(access).consumeTicket(jti, NOW.plusSeconds(60));
        verify(access).visit("issuer-subject");
        verify(audit).rejected(null, "xinjing:error", null, 403);
        verify(cache, never()).deleteObject(anyString());
        assertThat(entries).hasSize(1);
    }

    @Test
    void consumeCleansExpiredTicketsBeforeCheckingInsertCount()
    {
        var identities = mock(XinjingMapper.class);
        var service = new AccessManagementImpl(mock(SysUserMapper.class), mock(SysRoleMapper.class),
                mock(SysUserRoleMapper.class), mock(SysRoleMenuMapper.class), audit, false, identities,
                mock(com.app.common.config.XinjingSettings.class));
        Instant expiry = NOW.plusSeconds(60);
        when(identities.consumeTicket("once", expiry)).thenReturn(1, 0);
        assertThat(service.consumeTicket("once", expiry)).isTrue();
        assertThat(service.consumeTicket("once", expiry)).isFalse();
        var order = inOrder(identities);
        for (int i = 0; i < 2; i++)
        {
            order.verify(identities).purgeExpiredTickets();
            order.verify(identities).consumeTicket("once", expiry);
        }
    }

    @Test
    void pendingDeniedDisabledAndStaleVersionLeavePriorLoginAlone() throws Exception
    {
        var prior = browser(member(8L));
        when(access.visit("issuer-subject")).thenReturn(new AccessManagement.Visit(1, null), null,
                new AccessManagement.Visit(1, 9L));
        var target = member(9L);
        target.getUser().setStatus("1");
        for (String result : List.of("pending", "denied", "disabled"))
            isolated(get(ENTRY).param("xj_token", ticket().compact()).cookie(prior), result);
        target.getUser().setStatus("0");
        when(directory.current(9, 0)).thenReturn(Optional.empty());
        isolated(get(ENTRY).param("xj_token", ticket().compact()).cookie(prior), "error");
        isolated(get(ENTRY).param("xj_token", "invalid").cookie(prior), "error");
        verify(cache, never()).deleteObject(anyString());
        verify(audit, never()).signedOut(any());
        mvc.perform(get("/auth/me").cookie(prior)).andExpect(jsonPath("$.user.id").value(8));
    }

    @Test
    void switchOnlyRevokesPresentedLoginAndIgnoresPlainUserAndTicketExpiry() throws Exception
    {
        var a = member(8L);
        var prior = browser(a);
        var other = browser(a);
        member(9L);
        when(access.visit("issuer-subject")).thenReturn(new AccessManagement.Visit(1, 9L));
        var response = mvc.perform(get(ENTRY).cookie(prior).param("xj_token", ticket().compact())
                        .param("user", "1").param("dept", "admin").param("next", "//other.invalid"))
                .andExpect(status().isSeeOther()).andExpect(header().string("Location", "/tools/app#xj-entered"))
                .andExpect(header().string("Referrer-Policy", "no-referrer"))
                .andExpect(content().string("")).andReturn().getResponse();
        assertThat(response.getHeader("Set-Cookie")).contains("HttpOnly", "Path=/tools/api", "Max-Age=259200");
        var current = response.getCookie(sessions.cookieName());
        when(clock.instant()).thenReturn(NOW.plusSeconds(60));
        mvc.perform(get("/auth/me").cookie(current)).andExpect(status().isOk())
                .andExpect(jsonPath("$.user.id").value(9)).andExpect(jsonPath("$.expires_in").value(259140));
        mvc.perform(get("/auth/me").cookie(prior)).andExpect(status().isUnauthorized());
        mvc.perform(get("/auth/me").cookie(other)).andExpect(status().isOk());
        verify(audit).signedOut(8L);
        verify(audit).signedIn(eq(9L), eq(0L), any(), anyLong());
        assertThat(entries).hasSize(2);
    }

    @Test
    void revocationFailureBlocksIssueAndLaterFailureNeverRestoresOldLogin() throws Exception
    {
        var prior = browser(member(8L));
        member(9L);
        when(access.visit("issuer-subject")).thenReturn(new AccessManagement.Visit(1, 9L));
        doThrow(new IllegalStateException()).when(cache).deleteObject(anyString());
        isolated(get(ENTRY).cookie(prior).param("xj_token", ticket().compact()), "error");
        verify(cache, times(1)).setIfAbsent(anyString(), any(), anyLong(), any());
        doAnswer(call -> entries.remove(call.getArgument(0)) != null).when(cache).deleteObject(anyString());
        doThrow(new IllegalStateException()).when(cache).setIfAbsent(anyString(), any(), anyLong(), any());
        isolated(get(ENTRY).cookie(prior).param("xj_token", ticket().compact()), "error");
        assertThat(entries).isEmpty();
        verify(audit).signedOut(8L);
    }

    @Test
    void localPasswordPolicyAppliesToBothChannelsAndPasswordChanges() throws Exception
    {
        var local = member(8L);
        var excluded = member(9L);
        var hash = com.app.common.utils.SecurityUtils.encryptPassword("test-password");
        local.getUser().setPassword(hash);
        excluded.getUser().setPassword(hash);
        when(directory.findUserByUsername("reader8")).thenReturn(local.getUser());
        when(directory.findUserByUsername("reader9")).thenReturn(excluded.getUser());
        for (boolean web : List.of(true, false))
        {
            for (int id : List.of(8, 9))
            {
                var request = post("/auth/login").contentType("application/json")
                        .content("{\"username\":\"reader" + id + "\",\"password\":\"test-password\"}");
                if (web) request.header("X-App-Client", "browser").header("Origin", "http://localhost:15010");
                mvc.perform(request).andExpect(status().is(id == 8 ? 200 : 401));
            }
        }
        mvc.perform(put("/auth/password").cookie(browser(excluded)).header("X-App-Client", "browser")
                .header("Origin", "http://localhost:15010").contentType("application/json")
                .content("{\"old_password\":\"test-password\",\"new_password\":\"other-password\"}"))
                .andExpect(status().isUnauthorized());
        verify(directory, never()).updatePassword(anyLong(), anyLong(), any(), any());
        local.getUser().setPassword(com.app.common.config.XinjingSettings.NO_PASSWORD);
        mvc.perform(post("/auth/login").contentType("application/json")
                .content("{\"username\":\"reader8\",\"password\":\"test-password\"}")).andExpect(status().isUnauthorized());
    }

    @Test
    void memberOperationsRequireTheirOwnPermission() throws Exception
    {
        String path = "/admin/xinjing/identities";
        var manager = member(8L, "system:user:list");
        var cookie = browser(manager);
        when(access.pending(1, 10)).thenReturn(new AccessManagement.Page<>(
                List.of(new AccessManagement.Pending(3L, "****1234", NOW)), 1L));
        when(access.sources(List.of(9L, 10L))).thenReturn(new AccessManagement.Page<>(
                List.of(new AccessManagement.Source(9L, "local", null)), 1L));
        mvc.perform(get(path).cookie(cookie)).andExpect(status().isOk())
                .andExpect(jsonPath("$.rows[0].first_seen_at").value(NOW.toString()));
        mvc.perform(get(path).param("member_ids", "9", "10").cookie(cookie)).andExpect(status().isOk())
                .andExpect(jsonPath("$.rows[0].source").value("local")).andExpect(jsonPath("$.rows[0].subject_hint").doesNotExist());
        var result = new AccessManagement.ManagedMember(member(9L).getUser(), false);
        when(access.link(3L, "verified", null, 9L, null, null)).thenReturn(result);
        String body = "{\"pending_id\":3,\"expected_sub\":\"verified\",\"member_id\":9}";
        mvc.perform(post(path).cookie(cookie).contentType("application/json").content(body)).andExpect(status().isForbidden());
        for (String permission : List.of("system:user:add", "system:user:edit"))
        {
            member(8L, permission);
            mvc.perform(post(path).cookie(cookie).contentType("application/json").content(body)
                    .header("X-App-Client", "browser").header("Origin", "http://localhost:15010"))
                    .andExpect(status().is(permission.endsWith("edit") ? 200 : 403));
        }
        mvc.perform(post(path).cookie(cookie).contentType("application/json").content("{\"member_id\":9,\"password\":\"invalid\"}")
                .header("X-App-Client", "browser").header("Origin", "http://localhost:15010")).andExpect(status().isBadRequest());
        verify(access).link(3L, "verified", null, 9L, null, null);
        when(access.link(3L, "wrong", null, 9L, null, null)).thenThrow(
                new com.app.common.exception.ServiceException(com.app.common.error.CommonErrorCode.CONFLICT));
        mvc.perform(post(path).cookie(cookie).contentType("application/json").content(body.replace("verified", "wrong"))
                .header("X-App-Client", "browser").header("Origin", "http://localhost:15010"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.errorCode").value("COMMON.CONFLICT"))
                .andExpect(jsonPath("$.expected_sub").doesNotExist());
        member(8L, "system:user:add");
        when(access.link(null, null, "verified", null, "韩梅", List.of(100L))).thenReturn(result);
        mvc.perform(post(path).cookie(cookie).contentType("application/json")
                .content("{\"sub\":\"verified\",\"display_name\":\"韩梅\",\"role_ids\":[100]}")
                .header("X-App-Client", "browser").header("Origin", "http://localhost:15010"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.id").value(9))
                .andExpect(jsonPath("$.data.sub").doesNotExist());
    }

    private String paddedTicket(int length)
    {
        for (String extra : List.of("", "x", "xx"))
        {
            var builder = ticket().setHeaderParam("extra", extra);
            int empty = builder.claim("padding", "").compact().length();
            int n = (length - empty) * 3 / 4;
            for (int i = n - 2; i <= n + 2; i++)
            {
                String value = builder.claim("padding", "x".repeat(i)).compact();
                if (value.length() == length) return value;
            }
        }
        throw new AssertionError("test ticket length");
    }

    @Test
    @org.junit.jupiter.api.extension.ExtendWith(org.springframework.boot.test.system.OutputCaptureExtension.class)
    void signedBoundaryAndRootRedirectDoNotExposeQuery(org.springframework.boot.test.system.CapturedOutput output)
            throws Exception
    {
        var root = new SessionProperties("orders", "local", List.of("http://localhost:15010"), "/api", true);
        var verifier = context.getBean(com.app.core.web.service.XinjingTicketVerifier.class);
        var controller = new com.app.web.controller.auth.XinjingEntryController(verifier, access, directory, root, tokens, audit);
        var standalone = MockMvcBuilders.standaloneSetup(controller).addFilters(new RequestIdFilter()).build();
        when(access.visit("issuer-subject")).thenReturn(new AccessManagement.Visit(17L, null));
        String limit = paddedTicket(8192);
        standalone.perform(get(ENTRY).queryParam("xj_token", limit).queryParam("user", "raw-user-value")
                        .cookie(new Cookie(root.cookieName(), "previous"), new Cookie("other", "x".repeat(4000))))
                .andExpect(status().isSeeOther()).andExpect(header().string("Location", "/login#xj-pending"))
                .andExpect(header().doesNotExist("Set-Cookie"));
        isolated(get(ENTRY).queryParam("xj_token", paddedTicket(8193)), "error");
        verify(access).visit("issuer-subject");
        assertThat(output.getAll()).doesNotContain(limit, "issuer-subject", "raw-user-value", "xj_token=");
    }


    @Test
    void policyDenialIsDistinctFromStorageFailureAndPreservesPriorLogin() throws Exception
    {
        var prior = browser(member(8L));
        when(access.visit("issuer-subject")).thenThrow(new ServiceException(CommonErrorCode.FORBIDDEN))
                .thenThrow(new IllegalStateException());
        isolated(get(ENTRY).param("xj_token", ticket().compact()).cookie(prior), "denied");
        verify(audit).rejected(null, "xinjing:denied", null, 403);
        isolated(get(ENTRY).param("xj_token", ticket().compact()).cookie(prior), "error");
        verify(audit).rejected(null, "xinjing:error", null, 403);
        verify(cache, never()).deleteObject(anyString());
        mvc.perform(get("/auth/me").cookie(prior)).andExpect(jsonPath("$.user.id").value(8));
    }

    private void useLinkService(XinjingMapper identities, SysUserMapper users, SysUserRoleMapper memberships)
    {
        var service = new AccessManagementImpl(users, mock(SysRoleMapper.class), memberships,
                mock(SysRoleMenuMapper.class), audit, false, identities, mock(com.app.common.config.XinjingSettings.class));
        when(access.link(any(), any(), any(), any(), any(), any())).thenAnswer(call ->
                service.link(call.getArgument(0), call.getArgument(1), call.getArgument(2),
                        call.getArgument(3), call.getArgument(4), call.getArgument(5)));
    }

    @Test
    void onlyLockedIdentityIsAuditedOnMismatch() throws Exception
    {
        var cookie = browser(member(8L, "system:user:edit"));
        var identities = mock(XinjingMapper.class);
        var users = mock(SysUserMapper.class);
        useLinkService(identities, users, mock(SysUserRoleMapper.class));
        when(identities.lockId(3L)).thenReturn(new XinjingMapper.Identity(3L, "stored-subject", NOW, null));
        for (int id : List.of(3, 4))
        {
            var response = mvc.perform(post("/admin/xinjing/identities").cookie(cookie).contentType("application/json")
                    .content("{\"pending_id\":" + id + ",\"expected_sub\":\"wrong-subject\",\"member_id\":9}")
                    .header("X-App-Client", "browser").header("Origin", "http://localhost:15010"))
                    .andExpect(status().isConflict()).andReturn().getResponse();
            assertThat(response.getContentAsString()).doesNotContain("stored-subject", "wrong-subject");
        }
        verify(audit).rejected(8L, "xinjing:link", 3L, 409);
        verify(audit).rejected(8L, "xinjing:link", null, 409);
        verify(audit, times(2)).rejected(any(), any(), any(), anyInt());
        verify(audit, never()).success(anyLong(), any(), any(), any());
        verify(identities, never()).bind(anyLong(), anyLong());
        verifyNoInteractions(users);
    }

    @Test
    @org.junit.jupiter.api.extension.ExtendWith(org.springframework.boot.test.system.OutputCaptureExtension.class)
    void lockedIdentityRemainsTheAuditTargetOnRepeatAndOccupiedMember(
            org.springframework.boot.test.system.CapturedOutput output) throws Exception
    {
        var first = browser(member(7L, "system:user:edit"));
        var second = browser(member(8L, "system:user:edit"));
        var identities = mock(XinjingMapper.class);
        var users = mock(SysUserMapper.class);
        var memberships = mock(SysUserRoleMapper.class);
        useLinkService(identities, users, memberships);
        when(identities.lockId(17)).thenReturn(new XinjingMapper.Identity(17, "subject-a", NOW, null),
                new XinjingMapper.Identity(17, "subject-a", NOW, 9L));
        when(identities.lockId(18)).thenReturn(new XinjingMapper.Identity(18, "subject-b", NOW, null));
        var available = member(9L).getUser();
        when(users.lockMember(9)).thenReturn(available);
        when(identities.unavailable(eq(9L), any())).thenReturn(false, true);
        when(identities.bind(17, 9)).thenReturn(1);

        confirm(first, 17, "subject-a", 9, 200);
        confirm(second, 17, "subject-a", 10, 409);
        confirm(second, 18, "subject-b", 9, 409);

        verify(audit).success(7L, "xinjing:link", 9L, "identity=17");
        verify(audit).rejected(8L, "xinjing:link", 17L, 409);
        verify(audit).rejected(8L, "xinjing:link", 18L, 409);
        verifyNoMoreInteractions(audit);
        verify(identities).bind(17, 9);
        verify(identities).bind(anyLong(), anyLong());
        verify(identities, never()).register(anyString());
        verify(users, times(2)).lockMember(9);
        verifyNoMoreInteractions(users);
        verifyNoInteractions(memberships);
        assertThat(output.getAll()).doesNotContain("subject-a", "subject-b");
    }

    private void confirm(Cookie cookie, long pending, String subject, long member, int statusCode) throws Exception
    {
        String body = "{\"pending_id\":%d,\"expected_sub\":\"%s\",\"member_id\":%d}".formatted(pending, subject, member);
        var response = mvc.perform(post("/admin/xinjing/identities").cookie(cookie).contentType("application/json")
                        .content(body).header("X-App-Client", "browser").header("Origin", "http://localhost:15010"))
                .andExpect(status().is(statusCode)).andReturn().getResponse();
        assertThat(response.getContentAsString()).doesNotContain(subject);
    }

    @Test
    void signedSubjectMustFitLocalStorageBeforeLookup() throws Exception
    {
        String limit = "界".repeat(341) + "a";
        when(access.visit(limit)).thenReturn(new AccessManagement.Visit(17L, null));
        isolated(get(ENTRY).param("xj_token", ticket().setSubject(limit).compact()), "pending");
        for (String invalid : List.of(limit + "b", "a".repeat(4097), "a\0b", " a", "b ", "\u00a0c", "d\u3000"))
        {
            String signed = ticket().setSubject(invalid).compact();
            assertThat(signed.length()).isLessThan(8192);
            isolated(get(ENTRY).param("xj_token", signed), "error");
        }
        verify(access).visit(limit);
        verify(access).consumeTicket(anyString(), eq(NOW.plusSeconds(60)));
        verifyNoMoreInteractions(access);
        verifyNoInteractions(directory, cache);
    }

    @Test
    void prelinkValidatesUtf8BeforeWritesAndPendingConfirmationUsesExactValue() throws Exception
    {
        var cookie = browser(member(8L, "system:user:edit"));
        var identities = mock(XinjingMapper.class);
        var users = mock(SysUserMapper.class);
        useLinkService(identities, users, mock(SysUserRoleMapper.class));
        var mapper = new com.fasterxml.jackson.databind.ObjectMapper();
        String limit = "界".repeat(341) + "a";
        String path = "/admin/xinjing/identities";
        for (String invalid : List.of(limit + "b", "a\0b", " a", "b ", ""))
        {
            mvc.perform(post(path).cookie(cookie).contentType("application/json")
                    .content(mapper.writeValueAsBytes(Map.of("sub", invalid, "member_id", 9)))
                    .header("X-App-Client", "browser").header("Origin", "http://localhost:15010"))
                    .andExpect(status().isBadRequest());
        }
        verifyNoInteractions(identities, users);
        when(identities.lockId(17)).thenReturn(new XinjingMapper.Identity(17, limit, NOW, null));
        confirm(cookie, 17, limit + " ", 9, 409);
        verify(audit).rejected(8L, "xinjing:link", 17L, 409);
        verify(identities, never()).bind(anyLong(), anyLong());
        verify(audit, never()).success(anyLong(), any(), any(), any());
        verifyNoInteractions(users);

        when(identities.register(limit)).thenReturn(1);
        when(identities.lockSubject(limit)).thenReturn(new XinjingMapper.Identity(18, limit, NOW, null));
        var target = member(9L).getUser();
        when(users.lockMember(9)).thenReturn(target);
        when(identities.bind(18, 9)).thenReturn(1);
        mvc.perform(post(path).cookie(cookie).contentType("application/json")
                .content(mapper.writeValueAsBytes(Map.of("sub", limit, "member_id", 9)))
                .header("X-App-Client", "browser").header("Origin", "http://localhost:15010"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.data.id").value(9));
        verify(identities).register(limit);
        verify(identities).bind(18, 9);
    }

    @Test
    void bothIdentityViewsAllowEmptyPages() throws Exception
    {
        var cookie = browser(member(8L, "system:user:list"));
        when(access.pending(1, 10)).thenReturn(new AccessManagement.Page<>(List.of(), 0));
        when(access.sources(List.of(9L))).thenReturn(new AccessManagement.Page<>(List.of(), 0));
        String path = "/admin/xinjing/identities";
        for (var request : List.of(get(path), get(path).param("member_ids", "9")))
            mvc.perform(request.cookie(cookie)).andExpect(status().isOk())
                    .andExpect(jsonPath("$.rows").isEmpty()).andExpect(jsonPath("$.total").value(0));
    }


    @Test
    void explicitNullCannotMixLinkAlternatives() throws Exception
    {
        var cookie = browser(member(8L, "system:user:add", "system:user:edit"));
        var result = new AccessManagement.ManagedMember(member(9L).getUser(), false);
        when(access.link(null, null, "verified", 9L, null, null)).thenReturn(result);
        when(access.link(3L, "verified", null, null, "reader", List.of(2L))).thenReturn(result);
        for (String key : List.of("pending_id", "expected_sub", "display_name", "role_ids", "sub", "member_id"))
        {
            String fields = List.of("sub", "member_id").contains(key)
                    ? "\"pending_id\":3,\"expected_sub\":\"verified\",\"display_name\":\"reader\",\"role_ids\":[2]"
                    : "\"sub\":\"verified\",\"member_id\":9";
            mvc.perform(post("/admin/xinjing/identities").cookie(cookie).contentType("application/json")
                    .content("{" + fields + ",\"" + key + "\":null}")
                    .header("X-App-Client", "browser").header("Origin", "http://localhost:15010"))
                    .andExpect(status().isBadRequest());
        }
        verifyNoInteractions(access);
    }
}
