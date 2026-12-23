package com.platform.web.domain.request.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** 登录请求，只接收认证所需字段。 */
public record LoginRequest(
        @NotBlank(message = "用户名不能为空")
        @Size(max = 30, message = "用户名长度不能超过30个字符")
        String username,

        @NotBlank(message = "密码不能为空")
        @Size(max = 100, message = "密码长度不能超过100个字符")
        String password,

        @Size(max = 10, message = "验证码长度不能超过10个字符")
        String code,

        @Size(max = 64, message = "验证码标识长度不能超过64个字符")
        String uuid)
{
}
