package com.platform.common.core.service;

import java.util.Date;
import java.util.Optional;
import java.util.Set;

import com.platform.common.core.domain.entity.SysUser;
import com.platform.common.core.domain.model.LoginAuditRecord;

/**
 * 认证端口：登录与安全组件只依赖本接口查询用户与权限。
 * 用户、角色、菜单数据的实现由 system 模块提供，认证契约见 standards/auth-contract.md。
 */
public interface UserDirectory
{
    SysUser findUserByUsername(String username);

    Optional<SysUser> findUserById(Long userId);

    /**
     * 角色权限键集合；超级管理员包含 Constants.SUPER_ADMIN。
     */
    Set<String> findRoleKeys(Long userId);

    /**
     * 权限码集合；超级管理员包含 Constants.ALL_PERMISSION（*:*:*）。
     */
    Set<String> findPermissions(Long userId);

    boolean captchaEnabled();

    String loginIpDenylist();

    void recordLoginAudit(LoginAuditRecord record);

    void updateLoginInfo(Long userId, String loginIp, Date loginDate);

    boolean updatePassword(Long userId, String encodedPassword);
}
