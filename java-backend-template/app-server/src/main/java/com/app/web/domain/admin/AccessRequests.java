package com.app.web.domain.admin;

import java.util.List;
import jakarta.validation.constraints.*;
import com.app.web.domain.request.PasswordInput;
import com.fasterxml.jackson.annotation.JsonProperty;
import io.swagger.v3.oas.annotations.media.Schema;

public final class AccessRequests
{
    private AccessRequests() {}

    public record CreateMember(@NotBlank @Size(min = 1, max = 30) String username,
            @JsonProperty("display_name") @NotBlank @Size(min = 1, max = 30) String displayName,
            @NotBlank @PasswordInput.Valid
            @Schema(minLength = PasswordInput.MIN_LENGTH, maxLength = PasswordInput.MAX_LENGTH) String password,
            @JsonProperty("role_ids") @NotEmpty @Size(min = 1, max = 100) List<@NotNull @Positive Long> roleIds)
    {
        public CreateMember
        {
            if (username != null) username = username.strip();
            if (displayName != null) displayName = displayName.strip();
        }
    }

    public record SetRoles(@JsonProperty("role_ids") @NotNull @Size(max = 100)
            List<@NotNull @Positive Long> roleIds) {}
    public record SetStatus(@NotNull Boolean enabled) {}
    public record CreateRole(@NotBlank @Pattern(regexp = "^[a-z][a-z0-9-]{0,99}$") String key,
            @NotBlank @Size(min = 1, max = 30) String name, @NotNull List<@NotBlank String> permissions)
    {
        public CreateRole
        {
            if (name != null) name = name.strip();
        }
    }
    public record SetPermissions(@NotNull List<@NotBlank String> permissions) {}
}
