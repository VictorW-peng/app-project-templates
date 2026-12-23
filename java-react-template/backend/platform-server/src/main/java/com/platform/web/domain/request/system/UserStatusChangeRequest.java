package com.platform.web.domain.request.system;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;

/** 用户启停请求，只允许提交明确状态。 */
public record UserStatusChangeRequest(
        @NotNull(message = "用户编号不能为空") Long userId,
        @Pattern(regexp = "[01]", message = "用户状态只能是0或1") String status)
{
}
