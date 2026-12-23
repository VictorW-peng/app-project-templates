package com.platform.web.domain.request.system;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

/** 参数设置修改请求。 */
public record ConfigUpdateRequest(
        @NotNull(message = "参数编号不能为空") Long configId,
        @NotBlank(message = "参数名称不能为空") @Size(max = 100, message = "参数名称不能超过100个字符") String configName,
        @NotBlank(message = "参数键名不能为空") @Size(max = 100, message = "参数键名不能超过100个字符") @Pattern(regexp = "^[a-zA-Z][a-zA-Z0-9_.:-]*$", message = "参数键名格式不正确") String configKey,
        @NotBlank(message = "参数键值不能为空") @Size(max = 500, message = "参数键值不能超过500个字符") String configValue,
        @Pattern(regexp = "^[YN]$", message = "系统内置标记必须为Y或N") String configType,
        @Size(max = 500, message = "备注不能超过500个字符") String remark)
{
}
