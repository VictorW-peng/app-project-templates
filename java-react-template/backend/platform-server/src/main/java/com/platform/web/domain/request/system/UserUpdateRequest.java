package com.platform.web.domain.request.system;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import com.platform.common.xss.Xss;

/** 修改用户请求，不允许通过普通编辑接口修改密码和登录审计字段。 */
public record UserUpdateRequest(
        @NotNull(message = "用户编号不能为空")
        Long userId,
        Long deptId,

        @Size(max = 30, message = "用户账号长度不能超过30个字符")
        @Xss(message = "用户账号不能包含脚本字符")
        String userName,

        @Size(max = 30, message = "用户昵称长度不能超过30个字符")
        @Xss(message = "用户昵称不能包含脚本字符")
        String nickName,

        @Email(message = "邮箱格式不正确")
        @Size(max = 50, message = "邮箱长度不能超过50个字符")
        String email,

        @Size(max = 11, message = "手机号码长度不能超过11个字符")
        String phonenumber,

        @Size(max = 1, message = "用户性别值不正确")
        String sex,

        @Size(max = 1, message = "用户状态值不正确")
        String status,

        Long[] roleIds,
        Long[] postIds,

        @Size(max = 500, message = "备注长度不能超过500个字符")
        String remark)
{
}
