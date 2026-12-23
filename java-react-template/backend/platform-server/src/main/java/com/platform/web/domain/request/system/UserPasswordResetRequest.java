package com.platform.web.domain.request.system;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** 管理员重置用户密码请求。 */
public record UserPasswordResetRequest(
        @NotNull(message = "用户编号不能为空") Long userId,
        @NotBlank(message = "新密码不能为空")
        @Size(min = 5, max = 100, message = "用户密码长度必须在5到100个字符之间") String password)
{
}
