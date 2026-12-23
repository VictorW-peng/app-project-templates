package com.platform.web.domain.vo.system;

import java.util.Date;
import java.util.List;
import com.platform.common.annotation.Sensitive;
import com.platform.common.enums.DesensitizedType;

/**
 * 用户对外响应。明确排除 password、delFlag、params 等持久化和内部字段。
 */
public record UserVo(
        Long userId,
        Long deptId,
        String userName,
        String nickName,
        @Sensitive(desensitizedType = DesensitizedType.EMAIL) String email,
        @Sensitive(desensitizedType = DesensitizedType.PHONE) String phonenumber,
        String sex,
        String avatar,
        String status,
        String loginIp,
        Date loginDate,
        Date pwdUpdateDate,
        String createBy,
        Date createTime,
        String updateBy,
        Date updateTime,
        String remark,
        DepartmentSummaryVo dept,
        List<RoleSummaryVo> roles,
        Long[] roleIds,
        Long[] postIds,
        Long roleId)
{
}
