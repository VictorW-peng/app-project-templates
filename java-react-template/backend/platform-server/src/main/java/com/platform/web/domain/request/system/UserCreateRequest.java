package com.platform.web.domain.request.system;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import com.platform.common.xss.Xss;

/** 新增用户请求。客户端不能提交审计字段、删除标志和登录信息。 */
public record UserCreateRequest(
        Long deptId,

        @NotBlank(message = "用户账号不能为空")
        @Size(max = 30, message = "用户账号长度不能超过30个字符")
        @Xss(message = "用户账号不能包含脚本字符")
        String userName,

        @NotBlank(message = "用户昵称不能为空")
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

        @NotBlank(message = "用户密码不能为空")
        @Size(min = 5, max = 100, message = "用户密码长度必须在5到100个字符之间")
        String password,

        @Size(max = 1, message = "用户状态值不正确")
        String status,

        Long[] roleIds,
        Long[] postIds,

        @Size(max = 500, message = "备注长度不能超过500个字符")
        String remark)
{
}
