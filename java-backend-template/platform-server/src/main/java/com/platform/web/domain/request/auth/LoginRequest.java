package com.platform.web.domain.request.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import com.fasterxml.jackson.annotation.JsonProperty;

/** 登录请求；字段命名遵循 standards/auth-contract.md v1。 */
public record LoginRequest(
        @NotBlank(message = "用户名不能为空")
        @Size(max = 64, message = "用户名长度不能超过64个字符")
        String username,

        @NotBlank(message = "密码不能为空")
        @Size(min = 8, max = 256, message = "密码长度必须在8到256个字符之间")
        String password,

        @Size(max = 10, message = "验证码长度不能超过10个字符")
        String captcha,

        @JsonProperty("captcha_id")
        @Size(max = 64, message = "验证码标识长度不能超过64个字符")
        String captchaId)
{
}
