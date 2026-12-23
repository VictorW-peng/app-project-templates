package com.platform.web.domain.vo.system;

import java.util.Date;

/** 用户编辑和展示所需的角色字段。 */
public record RoleSummaryVo(
        Long roleId,
        String roleName,
        String roleKey,
        Integer roleSort,
        String dataScope,
        String status,
        String remark,
        Date createTime)
{
}
