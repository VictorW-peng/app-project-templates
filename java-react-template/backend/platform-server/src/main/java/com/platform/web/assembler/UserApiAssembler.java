package com.platform.web.assembler;

import java.util.Collections;
import java.util.List;
import com.platform.common.core.domain.entity.SysDept;
import com.platform.common.core.domain.entity.SysRole;
import com.platform.common.core.domain.entity.SysUser;
import com.platform.system.domain.SysPost;
import com.platform.web.domain.request.system.UserCreateRequest;
import com.platform.web.domain.request.system.UserPasswordResetRequest;
import com.platform.web.domain.request.system.UserStatusChangeRequest;
import com.platform.web.domain.request.system.UserUpdateRequest;
import com.platform.web.domain.vo.system.DepartmentSummaryVo;
import com.platform.web.domain.vo.system.PostSummaryVo;
import com.platform.web.domain.vo.system.RoleSummaryVo;
import com.platform.web.domain.vo.system.UserVo;

/** 用户 API 模型与持久化模型之间的显式装配边界。 */
public final class UserApiAssembler
{
    private UserApiAssembler()
    {
    }

    public static SysUser toDomain(UserCreateRequest request)
    {
        SysUser user = new SysUser();
        user.setDeptId(request.deptId());
        user.setUserName(request.userName());
        user.setNickName(request.nickName());
        user.setEmail(request.email());
        user.setPhonenumber(request.phonenumber());
        user.setSex(request.sex());
        user.setPassword(request.password());
        user.setStatus(request.status());
        user.setRoleIds(request.roleIds());
        user.setPostIds(request.postIds());
        user.setRemark(request.remark());
        return user;
    }

    public static SysUser toDomain(UserUpdateRequest request)
    {
        SysUser user = new SysUser();
        user.setUserId(request.userId());
        user.setDeptId(request.deptId());
        user.setUserName(request.userName());
        user.setNickName(request.nickName());
        user.setEmail(request.email());
        user.setPhonenumber(request.phonenumber());
        user.setSex(request.sex());
        user.setStatus(request.status());
        user.setRoleIds(request.roleIds());
        user.setPostIds(request.postIds());
        user.setRemark(request.remark());
        return user;
    }

    public static SysUser toDomain(UserPasswordResetRequest request)
    {
        SysUser user = new SysUser();
        user.setUserId(request.userId());
        user.setPassword(request.password());
        return user;
    }

    public static SysUser toDomain(UserStatusChangeRequest request)
    {
        SysUser user = new SysUser();
        user.setUserId(request.userId());
        user.setStatus(request.status());
        return user;
    }

    public static UserVo toVo(SysUser user)
    {
        if (user == null)
        {
            return null;
        }
        return new UserVo(
                user.getUserId(), user.getDeptId(), user.getUserName(), user.getNickName(), user.getEmail(),
                user.getPhonenumber(), user.getSex(), user.getAvatar(), user.getStatus(), user.getLoginIp(),
                user.getLoginDate(), user.getPwdUpdateDate(), user.getCreateBy(), user.getCreateTime(),
                user.getUpdateBy(), user.getUpdateTime(), user.getRemark(), toVo(user.getDept()),
                toRoleVos(user.getRoles()), user.getRoleIds(), user.getPostIds(), user.getRoleId());
    }

    public static List<UserVo> toUserVos(List<SysUser> users)
    {
        return users == null ? Collections.emptyList() : users.stream().map(UserApiAssembler::toVo).toList();
    }

    public static List<RoleSummaryVo> toRoleVos(List<SysRole> roles)
    {
        return roles == null ? Collections.emptyList() : roles.stream().map(UserApiAssembler::toVo).toList();
    }

    public static List<PostSummaryVo> toPostVos(List<SysPost> posts)
    {
        return posts == null ? Collections.emptyList() : posts.stream().map(UserApiAssembler::toVo).toList();
    }

    private static DepartmentSummaryVo toVo(SysDept dept)
    {
        return dept == null ? null : new DepartmentSummaryVo(dept.getDeptId(), dept.getDeptName());
    }

    private static RoleSummaryVo toVo(SysRole role)
    {
        return new RoleSummaryVo(role.getRoleId(), role.getRoleName(), role.getRoleKey(), role.getRoleSort(),
                role.getDataScope(), role.getStatus(), role.getRemark(), role.getCreateTime());
    }

    private static PostSummaryVo toVo(SysPost post)
    {
        return new PostSummaryVo(post.getPostId(), post.getPostCode(), post.getPostName(), post.getPostSort(),
                post.getStatus());
    }
}
