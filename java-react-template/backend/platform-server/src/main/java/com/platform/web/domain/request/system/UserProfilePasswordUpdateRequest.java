package com.platform.web.domain.request.system;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** 当前登录用户修改本人密码请求。 */
public record UserProfilePasswordUpdateRequest(
        @NotBlank(message = "旧密码不能为空")
        @Size(min = 5, max = 20, message = "旧密码长度必须在5到20个字符之间") String oldPassword,
        @NotBlank(message = "新密码不能为空")
        @Size(min = 5, max = 20, message = "新密码长度必须在5到20个字符之间") String newPassword,
        @NotBlank(message = "确认密码不能为空")
        @Size(min = 5, max = 20, message = "确认密码长度必须在5到20个字符之间") String confirmPassword)
{
}
