package com.app.web.domain.auth;

import java.util.List;
import java.util.Set;
import com.app.common.core.domain.entity.SysRole;
import com.app.common.core.domain.model.LoginUser;
import com.fasterxml.jackson.annotation.JsonProperty;
import io.swagger.v3.oas.annotations.media.Schema;

public final class AuthViews
{
    private AuthViews() {}

    public record PermissionUser(long id, String username, @JsonProperty("display_name") String displayName,
            List<String> roles, Set<String> permissions) {}
    public record Me(PermissionUser user, @JsonProperty("expires_in") long expiresIn) {}
    @Schema(additionalProperties = Schema.AdditionalPropertiesValue.FALSE)
    public record BrowserLogin(PermissionUser user, @JsonProperty("expires_in") long expiresIn) {}
    public record ApiLogin(PermissionUser user, @JsonProperty("expires_in") long expiresIn,
            @JsonProperty("access_token") String accessToken,
            @JsonProperty("token_type") @Schema(allowableValues = "Bearer") String tokenType) {}

    public static PermissionUser user(LoginUser login)
    {
        var user = login.getUser();
        String display = user.getNickName();
        return new PermissionUser(user.getUserId(), user.getUserName(),
                display == null || display.isBlank() ? user.getUserName() : display,
                user.getRoles().stream().map(SysRole::getRoleKey).toList(), login.getPermissions());
    }
}
