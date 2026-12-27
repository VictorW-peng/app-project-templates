package com.app.web.core.config;

import java.math.BigDecimal;
import java.util.List;
import java.util.Set;
import org.springdoc.core.customizers.GlobalOpenApiCustomizer;
import org.springdoc.core.models.GroupedOpenApi;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import com.app.common.config.AppProperties;
import com.app.core.config.properties.SessionProperties;
import io.swagger.v3.oas.models.*;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.media.*;
import io.swagger.v3.oas.models.parameters.HeaderParameter;
import io.swagger.v3.oas.models.responses.ApiResponse;
import io.swagger.v3.oas.models.security.*;
import io.swagger.v3.oas.models.servers.Server;

@Configuration
public class SwaggerConfig
{
    // 仅给本地应用契约补全必填字段，不改变派生项目后来添加的模型。
    private static final Set<String> LOCAL_MODELS = Set.of(
            "PasswordChangeRequest", "LoginRequest", "Me", "PermissionUser", "BrowserLogin", "ApiLogin",
            "CreateMember", "SetRoles", "SetStatus", "CreateRole", "SetPermissions", "Member", "Role", "RoleOption",
            "Permission", "MemberPage", "RolePage", "RoleOptionPage", "MemberResponse", "RoleResponse",
            "PendingPage", "SourcePage", "PendingIdentity", "MemberSource",
            "PermissionResponse", "ExampleList", "Item", "ExampleResponse");

    @Bean
    public OpenAPI customOpenApi(AppProperties app, SessionProperties sessions)
    {
        return new OpenAPI().servers(List.of(new Server().url("/api")))
                .info(new Info().title(app.getName()).version(app.getVersion()))
                .components(new Components()
                        .addSecuritySchemes("Bearer", new SecurityScheme().type(SecurityScheme.Type.HTTP).scheme("bearer"))
                        .addSecuritySchemes("Cookie", new SecurityScheme().type(SecurityScheme.Type.APIKEY)
                                .in(SecurityScheme.In.COOKIE).name(sessions.cookieName())));
    }

    @Bean
    @ConditionalOnProperty(name = "app.xinjing.mode", havingValue = "xinjing")
    public GroupedOpenApi xinjingApi()
    {
        return GroupedOpenApi.builder().group("xinjing").pathsToMatch("/xinjing/**", "/admin/xinjing/**").build();
    }

    @Bean
    public GlobalOpenApiCustomizer accessContract()
    {
        return api -> {
            api.getPaths().keySet().removeIf(path -> path.startsWith("/internal/"));
            api.getComponents()
                        .addSchemas("AuthError", new ObjectSchema().addProperty("error", new ObjectSchema()
                                .addProperty("code", new StringSchema()).addProperty("message", new StringSchema())
                                .addProperty("details", new Schema<>()).required(List.of("code", "message", "details")))
                                .required(List.of("error")))
                        .addSchemas("ApiError", new ObjectSchema().addProperty("code", new IntegerSchema())
                                .addProperty("msg", new StringSchema()).addProperty("errorCode", new StringSchema())
                                .required(List.of("code", "msg", "errorCode")));
            api.getComponents().getSchemas().forEach((name, schema) -> {
                if ("LinkIdentity".equals(name))
                {
                    schema.setAdditionalProperties(false);
                    schema.setAllOf(List.of(choice(List.of("pending_id", "expected_sub"), List.of("sub")),
                            choice(List.of("member_id"), List.of("display_name", "role_ids"))));
                    Schema<?> ids = (Schema<?>) schema.getProperties().get("role_ids");
                    ids.setUniqueItems(true);
                    ids.getItems().setMinimum(BigDecimal.ONE);
                }
                if (schema.getProperties() != null && LOCAL_MODELS.contains(name))
                {
                    var fields = new java.util.ArrayList<String>(schema.getProperties().keySet());
                    if ("MemberSource".equals(name)) fields.remove("subject_hint");
                    schema.setRequired(fields);
                    if (name.startsWith("Create") || name.startsWith("Set") || name.endsWith("Request"))
                    {
                        schema.setAdditionalProperties(false);
                        if (fields.contains("role_ids"))
                        {
                            Schema<?> ids = (Schema<?>) schema.getProperties().get("role_ids");
                            ids.setUniqueItems(true);
                            ids.getItems().setMinimum(BigDecimal.ONE);
                        }
                        if (fields.contains("permissions"))
                            ((Schema<?>) schema.getProperties().get("permissions")).setUniqueItems(true);
                        for (String key : List.of("password", "old_password", "new_password"))
                            if (fields.contains(key))
                                ((Schema<?>) schema.getProperties().get(key)).setDescription("非空白，最多 72 个 UTF-8 字节");
                    }
                    for (String field : List.of("id", "expires_in"))
                        if (fields.contains(field))
                            ((Schema<?>) schema.getProperties().get(field)).setMinimum(BigDecimal.ONE);
                }
            });
            api.getPaths().forEach((path, item) -> item.readOperationsMap().forEach((method, op) -> {
                boolean auth = path.startsWith("/auth/");
                if (!auth && !path.startsWith("/admin/") && !path.equals("/business/example")) return;
                boolean anonymous = path.equals("/auth/login");
                op.setSecurity(anonymous ? List.of() : List.of(new SecurityRequirement().addList("Cookie"),
                        new SecurityRequirement().addList("Bearer")));
                if (method != PathItem.HttpMethod.GET)
                {
                    op.addParametersItem(new HeaderParameter().name("X-App-Client")
                            .description("网页必传，Bearer 禁用").schema(new StringSchema().addEnumItem("browser")));
                    op.addParametersItem(new HeaderParameter().name("Origin").description("网页必传，精确匹配")
                            .schema(new StringSchema()));
                }
                if (path.equals("/auth/login") || path.equals("/auth/logout"))
                    op.getResponses().get(path.endsWith("login") ? "200" : "204").addHeaderObject("Set-Cookie",
                            new io.swagger.v3.oas.models.headers.Header().description("仅网页签发或清除 HttpOnly Cookie")
                                    .schema(new StringSchema()));
                for (String code : List.of("400", "401", "403", "404", "409", "500"))
                {
                    if (code.equals("404") && !path.contains("{id}")) continue;
                    if (code.equals("409") && !(method == PathItem.HttpMethod.POST && !auth)) continue;
                    op.getResponses().addApiResponse(code, new ApiResponse().description(error(code, auth))
                            .content(new Content().addMediaType("application/json", new MediaType().schema(
                                    new Schema<>().$ref("#/components/schemas/" + (auth ? "AuthError" : "ApiError"))))));
                }
            }));
        };
    }

    private static Schema<?> choice(List<String> first, List<String> second)
    {
        return new ComposedSchema().addOneOfItem(only(first, second)).addOneOfItem(only(second, first));
    }

    private static Schema<?> only(List<String> required, List<String> forbidden)
    {
        var excluded = new ComposedSchema();
        forbidden.forEach(field -> excluded.addAnyOfItem(new ObjectSchema().required(List.of(field))));
        return new ObjectSchema().required(required).not(excluded);
    }

    private static String error(String code, boolean auth)
    {
        return switch (code)
        {
            case "400" -> auth ? "invalid_request" : "COMMON.INVALID_ARGUMENT";
            case "401" -> auth ? "unauthenticated / invalid_credentials" : "AUTH.UNAUTHORIZED";
            case "403" -> auth ? "permission_denied / account_locked" : "AUTH.FORBIDDEN";
            case "404" -> "COMMON.NOT_FOUND";
            case "409" -> "COMMON.CONFLICT";
            default -> auth ? "internal_error" : "SYSTEM.INTERNAL_ERROR";
        };
    }
}
