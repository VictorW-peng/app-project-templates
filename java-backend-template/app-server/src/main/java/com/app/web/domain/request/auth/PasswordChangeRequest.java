package com.app.web.domain.request.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import com.fasterxml.jackson.annotation.JsonProperty;

/** 修改当前用户密码请求；字段命名遵循 standards/auth-contract.md v1。 */
public record PasswordChangeRequest(
        @NotBlank(message = "旧密码不能为空")
        @JsonProperty("old_password")
        @Size(min = 8, max = 256, message = "旧密码长度必须在8到256个字符之间")
        String oldPassword,

        @NotBlank(message = "新密码不能为空")
        @JsonProperty("new_password")
        @Size(min = 8, max = 256, message = "新密码长度必须在8到256个字符之间")
        String newPassword)
{
    public PasswordChangeRequest
    {
        com.app.web.domain.request.PasswordInput.check(oldPassword);
        com.app.web.domain.request.PasswordInput.check(newPassword);
    }
}
