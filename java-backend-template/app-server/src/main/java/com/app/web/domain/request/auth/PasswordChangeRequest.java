package com.app.web.domain.request.auth;

import com.app.web.domain.request.PasswordInput;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;

import com.fasterxml.jackson.annotation.JsonProperty;

/** 修改当前用户密码请求；字段命名遵循 standards/auth-contract.md v1。 */
public record PasswordChangeRequest(
        @NotBlank(message = "旧密码不能为空")
        @JsonProperty("old_password")
        @PasswordInput.Valid
        @Schema(minLength = PasswordInput.MIN_LENGTH, maxLength = PasswordInput.MAX_LENGTH)
        String oldPassword,

        @NotBlank(message = "新密码不能为空")
        @JsonProperty("new_password")
        @PasswordInput.Valid
        @Schema(minLength = PasswordInput.MIN_LENGTH, maxLength = PasswordInput.MAX_LENGTH)
        String newPassword) {}
