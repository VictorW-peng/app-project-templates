package com.app.web.contract;

import java.io.IOException;
import java.nio.file.*;
import java.time.*;
import java.util.*;
import jakarta.servlet.Filter;
import jakarta.servlet.http.Cookie;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import com.app.business.example.service.ExampleService;
import com.app.common.core.cache.CacheService;
import com.app.common.core.domain.entity.SysUser;
import com.app.common.core.domain.model.LoginUser;
import com.app.common.core.service.AccessAudit;
import com.app.common.core.service.UserDirectory;
import com.app.common.utils.RequestContext;
import com.app.core.config.properties.SessionProperties;
import com.app.core.security.filter.Credential;
import com.app.core.web.filter.RequestIdFilter;
import com.app.core.web.service.TokenService;
import com.app.system.service.AccessManagement;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(classes = SessionSecurityTest.Web.class, properties = {
        "AUTH_WEB_ORIGINS=http://localhost:15010", "TOKEN_SECRET=${random.uuid}", "logging.file.name=",
        "AGENT_BRIDGE_ENABLED=true", "AGENT_BRIDGE_APP_ID=tools-agent",
        "management.endpoint.health.validate-group-membership=false", "springdoc.api-docs.enabled=false",
        "springdoc.swagger-ui.enabled=false"})
class AgentAccessContractTest
{
    private static final String KEY = UUID.randomUUID().toString();
    private static final String HEADER = "X-Agent-Service-Token";
    private static final String ROOT = "/internal/agent/v1/";
    private static final String AGENT = "business:agent:use";
    private static final String QUERY = "business:example:query";
    private static final String LIST = "tooling/in-use";
    private static final Instant NOW = Instant.ofEpochSecond(1800000000L);
    private final ObjectMapper json = new ObjectMapper();
    private final Map<String, Object> entries = new HashMap<>();
    private JsonNode vectors;
    private MockMvc mvc;
    private LoginUser login;
    @MockitoBean Clock clock;
    @MockitoBean AccessManagement access;
    @MockitoBean AccessAudit audit;
    @MockitoBean UserDirectory directory;
    @MockitoBean CacheService cache;
    @MockitoBean ExampleService tooling;
    @Autowired TokenService tokens;
    @Autowired SessionProperties sessions;
    @Autowired WebApplicationContext context;

    @DynamicPropertySource
    static void settings(DynamicPropertyRegistry registry)
    {
        registry.add("AGENT_BRIDGE_TOKEN", () -> KEY);
    }

    static Path vectorsPath(Path module) throws IOException
    {
        Path root = module.getParent();
        Path manifest = root.resolve("application.json");
        // 派生工程按声明的后端相对路径回到项目根，不在祖先目录中搜索样例。
        if (Files.isRegularFile(manifest))
        {
            String declared = new ObjectMapper().readTree(Files.readAllBytes(manifest)).path("project_dir").asText();
            if (!".".equals(declared))
            {
                Path directory = Path.of(declared);
                if (declared.isBlank() || directory.getRoot() != null || !root.endsWith(directory))
                    throw new IOException("application.json project_dir does not match " + root);
                for (Path ignored : directory) root = root.getParent();
            }
        }
        else if (root.endsWith("java-backend-template")) root = root.getParent();
        return root.resolve("standards/agent-access-v1.json");
    }

    @BeforeEach
    void setup() throws Exception
    {
        vectors = json.readTree(Files.readAllBytes(vectorsPath(Path.of("").toAbsolutePath())));
        mvc = MockMvcBuilders.webAppContextSetup(context)
                .addFilters(new RequestIdFilter(), context.getBean("springSecurityFilterChain", Filter.class)).build();
        when(clock.instant()).thenReturn(NOW);
        when(cache.setIfAbsent(anyString(), any(), anyLong(), any())).thenAnswer(call ->
                entries.putIfAbsent(call.getArgument(0), call.getArgument(1)) == null);
        when(cache.getCacheObject(anyString())).thenAnswer(call -> entries.get(call.getArgument(0)));
        when(cache.deleteObject(anyString())).thenAnswer(call -> entries.remove(call.getArgument(0)) != null);
        grant(AGENT, QUERY);
    }

    private void grant(String... permissions)
    {
        var user = new SysUser();
        user.setUserId(42L);
        user.setSessionVersion(7);
        login = new LoginUser(42L, null, user, Set.of(permissions));
        when(directory.current(42, 7)).thenReturn(Optional.of(login));
    }

    private Credential issue(boolean web)
    {
        return new Credential(web, tokens.issue(login, new Credential(web, null)).token());
    }

    private Cookie cookie(Credential login) { return new Cookie(sessions.cookieName(), login.token()); }

    private ObjectNode body(String op) { return vectors.path(op).get(0).deepCopy(); }

    private MockHttpServletRequestBuilder request(String op, ObjectNode payload)
    {
        return post(ROOT + op).header(HEADER, KEY).contentType("application/json").content(payload.toString());
    }

    private JsonNode ok(MockHttpServletRequestBuilder request) throws Exception
    {
        var response = mvc.perform(request).andExpect(status().isOk()).andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(header().doesNotExist("Set-Cookie")).andReturn().getResponse();
        return json.readTree(response.getContentAsByteArray());
    }

    private void denied(MockHttpServletRequestBuilder request, String code) throws Exception
    {
        var expected = vectors.path("errors").get(code);
        var response = mvc.perform(request).andExpect(status().is(expected.get(0).asInt())).andReturn().getResponse();
        assertThat(json.readTree(response.getContentAsByteArray())).isEqualTo(expected.get(1));
    }

    private String resolve(Credential credential) throws Exception
    {
        var request = request("resolve", body("resolve"));
        if (credential.browser()) request.cookie(cookie(credential));
        else request.header("Authorization", "Bearer " + credential.token());
        var result = ok(request);
        var ref = result.path("session_ref").asText();
        ObjectNode expected = vectors.at("/resolve/1").deepCopy();
        assertThat(result).isEqualTo(expected.put("session_ref", ref));
        assertThat(entries.keySet()).anyMatch(key -> key.endsWith(":" + ref));
        return ref;
    }

    private ObjectNode decision(String ref, String kind)
    {
        return body("decide").put("session_ref", ref).set("target", vectors.path("targets").path(kind).get(0).deepCopy());
    }

    @Test
    void oneSessionIsNeverReplacedByAnother() throws Exception
    {
        var a = issue(true);
        String first = resolve(a);
        String second = resolve(issue(false));
        assertThat(resolve(a)).isEqualTo(first).isNotEqualTo(second);
        tokens.revoke(a);
        assertThat(resolve(issue(true))).isNotIn(first, second);
        denied(request("decide", decision(first, "app")), "unauthenticated");
        ok(request("decide", decision(second, "app")));
        when(directory.current(42, 7)).thenReturn(Optional.empty());
        denied(request("decide", decision(second, "app")), "unauthenticated");
        when(directory.current(42, 8)).thenReturn(Optional.of(login));
        denied(request("decide", decision(second, "app")), "unauthenticated");
        verify(directory, never()).current(42, 8);
        verify(cache, times(3)).setIfAbsent(anyString(), any(), anyLong(), any());
    }

    @Test
    void actualMethodAndCredentialChannelAreChecked() throws Exception
    {
        Cookie cookie = cookie(issue(true));
        var read = body("resolve");
        var write = body("resolve").put("method", "POST");
        ok(request("resolve", read).cookie(cookie));
        ok(request("resolve", write).cookie(cookie).header("Origin", "http://localhost:15010").header("X-App-Client", "browser"));
        denied(request("resolve", write).cookie(cookie), "origin_denied");
        denied(request("resolve", write).cookie(cookie).header("Origin", "https://other.invalid")
                .header("X-App-Client", "browser"), "origin_denied");
        denied(request("resolve", read).cookie(cookie).header("Origin", "https://other.invalid"), "origin_denied");
        denied(request("resolve", read).cookie(cookie).header("Origin", "http://localhost:15010", "https://other.invalid"),
                "origin_denied");
        denied(request("resolve", write).cookie(cookie).header("X-App-Client", "browser", "browser"), "invalid_request");
        denied(request("resolve", read).cookie(cookie, cookie), "invalid_request");
        denied(request("resolve", read).cookie(cookie).header("Authorization", "Bearer mixed"), "invalid_request");
        denied(request("resolve", read).header("Authorization", "Bearer a", "Bearer b"), "invalid_request");
        denied(request("resolve", read.put("method", "get")).cookie(cookie), "invalid_request");
        denied(request("resolve", body("resolve")), "unauthenticated");
        denied(request("resolve", body("resolve")).header("Authorization", "Bearer " + cookie.getValue()), "unauthenticated");
    }

    @Test
    void rechecksRejectUntrustedOrDuplicateOrigins() throws Exception
    {
        String ref = resolve(issue(false));
        for (String op : List.of("decide", LIST))
        {
            var payload = body(op).put("session_ref", ref);
            denied(request(op, payload).header("Origin", "null"), "origin_denied");
            denied(request(op, payload).header("Origin", "http://localhost:15010", "http://localhost:15010"),
                    "origin_denied");
        }
        verifyNoInteractions(tooling);
    }

    @Test
    void privateIdentifiersNeverBecomeAuditOrResponseIds() throws Exception
    {
        var credential = issue(false);
        String ref = resolve(credential);
        var ids = new ArrayList<String>();
        doAnswer(call -> ids.add(RequestContext.getRequestId())).when(audit).agent(any(), anyString(), anyInt(), anyString());
        var query = body(LIST).put("session_ref", ref).put("run_id", KEY);
        for (var request : List.of(
                request("resolve", body("resolve")).header("Authorization", "Bearer " + credential.token()),
                request("decide", decision(ref, "app")), request(LIST, query)))
        {
            var response = mvc.perform(request.header("X-Request-ID", ref)).andExpect(status().isOk())
                    .andReturn().getResponse();
            assertThat(response.getHeader("X-Request-ID")).matches("[a-f0-9]{32}").isEqualTo(ids.get(ids.size() - 1));
        }
        verify(audit).agent(42L, "agent:tooling/in-use", 200, "invocation_id=i1");
        var target = decision(ref, "tool");
        ((ObjectNode) target.get("target")).put("run_id", KEY);
        ok(request("decide", target).header("X-Request-ID", "check-01"));
        verify(audit, times(2)).agent(42L, "agent:decide", 200, "");
        assertThat(ids).endsWith("check-01");
        var rejected = mvc.perform(request("decide", target).header("Origin", "null").header("X-Request-ID", ref))
                .andExpect(status().isForbidden()).andReturn().getResponse();
        assertThat(rejected.getHeader("X-Request-ID")).matches("[a-f0-9]{32}").isEqualTo(ids.get(ids.size() - 1));
    }

    @Test
    void serviceAndApplicationAreCheckedFirst() throws Exception
    {
        denied(post(ROOT + "decide").contentType("application/json").content(body("decide").toString()), "service_denied");
        denied(request("resolve", body("resolve")).header(HEADER, KEY), "service_denied");
        denied(post(ROOT + "resolve").header(HEADER, "wrong").contentType("application/json").content("{"), "service_denied");
        for (String op : List.of("resolve", "decide", LIST))
            denied(request(op, body(op).put("app_id", "another")), "service_denied");
        denied(request("decide", body("decide")).header("Authorization", "Bearer mixed"), "invalid_request");
        denied(request(LIST, body(LIST)).cookie(new Cookie(sessions.cookieName(), "mixed")), "invalid_request");
        denied(request("resolve", body("resolve").put("user_id", "42")), "invalid_request");
        denied(request("resolve", body("resolve")).contentType("text/plain"), "invalid_request");
        denied(request("resolve", body("resolve")).queryParam("extra", "value"), "invalid_request");
        mvc.perform(get(ROOT + "resolve").header(HEADER, KEY)).andExpect(status().isNotFound());
        denied(request("decide", body("decide").put("session_ref", "")), "invalid_request");
        verifyNoInteractions(cache, directory, tooling);
    }

    @Test
    void vectorsCheckExactTargetsAndRecheckBeforeReading() throws Exception
    {
        String ref = resolve(issue(false));
        for (String kind : List.of("app", "agent", "tool", "reuse"))
            assertThat(ok(request("decide", decision(ref, kind)))).isEqualTo(vectors.path("targets").path(kind).get(1));
        verifyNoInteractions(tooling);
        var query = body(LIST).put("session_ref", ref);
        for (var rights : List.of(List.of(QUERY), List.of(AGENT), List.<String>of()))
        {
            grant(rights.toArray(String[]::new));
            ok(request("decide", decision(ref, "app")));
            if (rights.contains(AGENT)) ok(request("decide", decision(ref, "agent")));
            else denied(request("decide", decision(ref, "agent")), "access_denied");
            for (var kind : List.of("tool", "reuse")) denied(request("decide", decision(ref, kind)), "access_denied");
            denied(request(LIST, query), "access_denied");
        }
        grant(AGENT, QUERY);
        denied(request(LIST, query.deepCopy().put("scope_ref", "other")), "access_denied");
        verifyNoInteractions(tooling);
        when(tooling.list()).thenReturn(new ExampleService().list()).thenReturn(List.of());
        assertThat(ok(request(LIST, query))).isEqualTo(vectors.path(LIST).get(1));
        assertThat(ok(request(LIST, query)).path("items").size()).isZero();
        verify(audit, times(2)).agent(42L, "agent:tooling/in-use", 200, "run_id=r1 invocation_id=i1");
        verify(audit, times(4)).agent(42L, "agent:tooling/in-use", 403, "run_id=r1 invocation_id=i1");
        denied(request(LIST, query.put("scope_ref", "other").put("run_id", ref).put("invocation_id", ref)),
                "access_denied");
        verify(audit).agent(42L, "agent:tooling/in-use", 403, "");
        verify(tooling, times(2)).list();
    }

    @Test
    void revocationAndStorageFailureBetweenDispatchAndReadNeverReturnAnEmptyResult() throws Exception
    {
        var a = issue(true);
        String ref = resolve(a);
        ok(request("decide", decision(ref, "tool")));
        var query = body(LIST).put("session_ref", ref);
        tokens.issue(login, a);
        denied(request(LIST, query), "unauthenticated");
        denied(request("decide", decision(ref, "reuse")), "unauthenticated");
        when(cache.getCacheObject(anyString())).thenThrow(new IllegalStateException("private"));
        denied(request(LIST, query), "access_unavailable");
        verifyNoInteractions(tooling);
    }

    @Test
    void unsupportedTargetsAndStaleReferencesFailClosed() throws Exception
    {
        var ref = resolve(issue(false));
        for (String key : List.of("kind", "source", "arguments", "initiator", "extra"))
        {
            var invalid = decision(ref, "tool");
            ((ObjectNode)invalid.get("target")).put(key, "other");
            denied(request("decide", invalid), "access_denied");
        }
        var reuse = decision(ref, "reuse");
        ((ObjectNode)reuse.get("target")).put("scope_ref", "other");
        denied(request("decide", reuse), "access_denied");
        denied(request("decide", decision(ref, "tool").put("user_id", "43")), "unauthenticated");
        when(clock.instant()).thenReturn(NOW.plusSeconds(259199));
        ok(request("decide", decision(ref, "tool")));
        when(clock.instant()).thenReturn(NOW.plusSeconds(259200));
        denied(request("decide", decision(ref, "tool")), "unauthenticated");
        denied(request(LIST, body(LIST).put("session_ref", ref)), "unauthenticated");
        when(clock.instant()).thenReturn(NOW);
        when(directory.current(42, 7)).thenThrow(new IllegalStateException("private"));
        denied(request("decide", decision(ref, "app")), "access_unavailable");
        verifyNoInteractions(tooling);
    }
}
