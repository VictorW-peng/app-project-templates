package com.app.web.domain.request.auth;

import com.app.web.domain.request.PasswordInput;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** 登录请求；字段命名遵循 standards/auth-contract.md v1。 */
public record LoginRequest(
        @NotBlank(message = "用户名不能为空")
        @Size(min = 1, max = 64, message = "用户名长度不能超过64个字符")
        String username,

        @NotBlank(message = "密码不能为空")
        @PasswordInput.Valid
        @Schema(minLength = PasswordInput.MIN_LENGTH, maxLength = PasswordInput.MAX_LENGTH)
        String password) {}
