package com.platform.web.domain.vo.system;

import java.util.Date;

/** 参数设置响应视图。 */
public record ConfigVo(
        Long configId,
        String configName,
        String configKey,
        String configValue,
        String configType,
        String createBy,
        Date createTime,
        String updateBy,
        Date updateTime,
        String remark)
{
}
