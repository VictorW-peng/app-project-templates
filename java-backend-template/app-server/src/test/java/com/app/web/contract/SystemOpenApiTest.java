package com.app.web.contract;

import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.EnableAutoConfiguration;
import org.springframework.boot.jdbc.autoconfigure.DataSourceAutoConfiguration;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import com.app.common.config.AppProperties;
import com.app.common.core.service.UserDirectory;
import com.app.core.web.service.*;
import com.app.web.controller.auth.AuthController;
import com.app.web.core.config.SwaggerConfig;
import com.fasterxml.jackson.databind.ObjectMapper;
import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(classes = SystemOpenApiTest.Web.class, properties = {
        "AUTH_LOGIN_MODE=xinjing", "AGENT_BRIDGE_ENABLED=true", "AUTH_WEB_ORIGINS=http://localhost:15010", "logging.file.name=", "management.endpoint.health.validate-group-membership=false", "springdoc.api-docs.enabled=true", "springdoc.swagger-ui.enabled=false"})
class SystemOpenApiTest
{
    @Configuration(proxyBeanMethods = false)
    @EnableAutoConfiguration(exclude = {DataSourceAutoConfiguration.class,
            com.alibaba.druid.spring.boot4.autoconfigure.DruidDataSourceAutoConfigure.class})
    @org.springframework.boot.context.properties.EnableConfigurationProperties(com.app.core.config.properties.SessionProperties.class)
    @Import({com.app.web.controller.admin.XinjingIdentityController.class,
            com.app.web.controller.auth.XinjingEntryController.class,
            com.app.web.controller.internal.AgentAccessController.class,
            com.app.web.controller.internal.AgentAccessAdvice.class,
            com.app.business.example.controller.InternalToolingController.class,
            com.app.business.example.controller.ExampleController.class,
            com.app.business.example.service.ExampleService.class, com.app.web.controller.admin.AccessController.class,
            SwaggerConfig.class, AppProperties.class, AuthController.class})
    static class Web {}

    @MockitoBean com.app.system.service.AccessManagement access;
    @MockitoBean com.app.core.security.handle.LogoutSuccessHandlerImpl logout;
    @MockitoBean com.app.common.core.service.AccessAudit audit;
    @MockitoBean com.app.core.web.service.XinjingTicketVerifier verifier;
    @MockitoBean SysLoginService login;
    @MockitoBean com.app.core.web.service.AgentBridge bridge;
    @MockitoBean TokenService tokens;
    @MockitoBean UserDirectory directory;
    @MockitoBean SysPasswordService passwords;
    @Autowired WebApplicationContext context;
    @Autowired AppProperties app;
    @Autowired com.app.core.config.properties.SessionProperties sessions;

    @Test
    void exportXinjingContract() throws Exception
    {
        byte[] json = MockMvcBuilders.webAppContextSetup(context).build()
                .perform(get("/api/v3/api-docs/xinjing").contextPath("/api"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        var doc = new ObjectMapper().readTree(json);
        assertThat(doc.path("paths").size()).isEqualTo(2);
        assertThat(doc.at("/paths/~1xinjing~1entry").size()).isEqualTo(1);
        assertThat(doc.at("/paths/~1xinjing~1entry/get/responses").has("303")).isTrue();
        var admin = doc.at("/paths/~1admin~1xinjing~1identities");
        assertThat(admin.size()).isEqualTo(2);
        var pages = admin.at("/get/responses/200/content/application~1json/schema");
        assertThat(pages.path("anyOf").size()).isEqualTo(2);
        assertThat(pages.has("oneOf")).isFalse();
        var link = doc.at("/components/schemas/LinkIdentity");
        assertThat(link.path("allOf").size()).isEqualTo(2);
        for (var choice : link.path("allOf"))
        {
            var branches = choice.path("oneOf");
            assertThat(branches.size()).isEqualTo(2);
            for (int i = 0; i < 2; i++)
            {
                var excluded = branches.get(i).at("/not/anyOf");
                var opposite = branches.get(1 - i).path("required");
                assertThat(excluded.size()).isEqualTo(opposite.size()).isPositive();
                for (int j = 0; j < opposite.size(); j++)
                    assertThat(excluded.get(j).at("/required/0")).isEqualTo(opposite.get(j));
            }
        }
        assertThat(link.at("/properties/sub/pattern").asText()).isNotBlank();
        assertThat(admin.at("/get/operationId").asText()).isEqualTo("xinjingIdentities");
        assertThat(admin.at("/post/operationId").asText()).isEqualTo("linkXinjingIdentity");
        assertThat(admin.at("/post/responses").has("409")).isTrue();
        assertThat(doc.toString()).contains("member_ids", "expected_sub", "pending_id", "first_seen_at", "subject_hint");
        Path file = Path.of("target/openapi/xinjing.json");
        Files.createDirectories(file.getParent());
        if (!Files.exists(file) || !java.util.Arrays.equals(Files.readAllBytes(file), json))
            Files.write(file, json);
    }

    @Test
    void exportSystemContract() throws Exception
    {
        byte[] json = MockMvcBuilders.webAppContextSetup(context).build()
                .perform(get("/api/v3/api-docs/system").contextPath("/api"))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray();
        var doc = new ObjectMapper().readTree(json);
        int operations = 0;
        for (var path : doc.path("paths")) operations += path.size();
        assertThat(operations).isEqualTo(14);
        assertThat(doc.path("paths").size()).isEqualTo(12);
        assertThat(context.getBean(com.app.web.controller.internal.AgentAccessController.class)).isNotNull();
        assertThat(context.getBean(com.app.business.example.controller.InternalToolingController.class)).isNotNull();
        assertThat(doc.toString()).doesNotContain("/internal/", "session_ref", "scope_ref", "X-Agent-Service-Token");
        assertThat(doc.toString()).doesNotContainIgnoringCase("captcha");
        assertThat(doc.at("/info/title").asText()).isEqualTo(app.getName());
        assertThat(doc.at("/components/securitySchemes/Cookie/name").asText()).isEqualTo(sessions.cookieName());
        var schemas = doc.at("/components/schemas");
        assertThat(schemas.at("/LoginRequest/properties").properties()).extracting(java.util.Map.Entry::getKey)
                .containsExactlyInAnyOrder("username", "password");
        assertThat(schemas.at("/LoginRequest/required").size()).isEqualTo(2);
        for (String path : java.util.List.of("/LoginRequest/properties/password",
                "/PasswordChangeRequest/properties/old_password", "/PasswordChangeRequest/properties/new_password",
                "/CreateMember/properties/password"))
        {
            assertThat(schemas.at(path + "/minLength").asInt()).as(path).isEqualTo(8);
            assertThat(schemas.at(path + "/maxLength").asInt()).as(path).isEqualTo(256);
        }
        assertThat(schemas.at("/LoginRequest/additionalProperties").asBoolean(true)).isFalse();
        assertThat(schemas.at("/BrowserLogin/properties").properties()).extracting(java.util.Map.Entry::getKey)
                .containsExactlyInAnyOrder("user", "expires_in");
        assertThat(schemas.at("/ApiLogin/properties").properties()).extracting(java.util.Map.Entry::getKey)
                .containsExactlyInAnyOrder("user", "expires_in", "access_token", "token_type");
        assertThat(doc.at("/servers/0/url").asText()).isEqualTo("/api");
        assertThat(doc.at("/paths/~1auth~1login/post/responses/200/content/application~1json/schema/oneOf").size()).isEqualTo(2);
        assertThat(doc.at("/paths/~1auth~1logout/post/responses/204").has("content")).isFalse();
        for (String error : java.util.List.of("AuthError", "ApiError"))
            assertThat(doc.at("/components/schemas").has(error)).isTrue();
        doc.path("paths").properties().forEach(entry -> entry.getValue().forEach(operation -> {
            String path = entry.getKey();
            boolean anonymous = path.equals("/auth/login");
            assertThat(operation.path("security").size()).as(path).isEqualTo(anonymous ? 0 : 2);
            String error = path.startsWith("/auth/") ? "AuthError" : "ApiError";
            for (String status : java.util.List.of("400", "403", "500"))
                assertThat(operation.at("/responses/" + status + "/content/application~1json/schema/$ref").asText())
                        .isEqualTo("#/components/schemas/" + error);
            if (!anonymous) assertThat(operation.path("responses").has("401")).isTrue();
        }));
        assertThat(doc.at("/components/schemas/BrowserLogin/properties").has("access_token")).isFalse();
        assertThat(doc.at("/components/schemas/ApiLogin/properties").has("access_token")).isTrue();
        assertThat(doc.at("/components/schemas/Me/properties").has("expires_in")).isTrue();
        assertThat(doc.at("/components/schemas/Member/properties").has("password")).isFalse();
        assertThat(doc.at("/components/securitySchemes/Cookie/in").asText()).isEqualTo("cookie");
        assertThat(doc.at("/components/securitySchemes/Bearer/scheme").asText()).isEqualTo("bearer");
        assertThat(doc.at("/components/schemas/CreateMember/properties/role_ids/minItems").asInt()).isEqualTo(1);
        assertThat(doc.at("/components/schemas/SetRoles/properties/role_ids/uniqueItems").asBoolean()).isTrue();
        assertThat(doc.at("/components/schemas/SetRoles/properties/role_ids/items/minimum").asInt()).isEqualTo(1);
        assertThat(doc.at("/components/schemas/CreateRole/properties/name/minLength").asInt()).isEqualTo(1);
        Path file = Path.of("target/openapi/system.json");
        Files.createDirectories(file.getParent());
        if (!Files.exists(file) || !java.util.Arrays.equals(Files.readAllBytes(file), json))
            Files.write(file, json);
    }
}
