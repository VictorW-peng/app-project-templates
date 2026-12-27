package com.app.common.core.service;

import java.util.Date;
import java.util.Optional;

import com.app.common.core.domain.entity.SysUser;
import com.app.common.core.domain.model.LoginUser;
import com.app.common.core.domain.model.LoginAuditRecord;

/**
 * 认证端口：登录与安全组件只依赖本接口查询用户与权限。
 * 用户、角色、菜单数据的实现由 system 模块提供，认证契约见 standards/auth-contract.md。
 */
public interface UserDirectory
{
    SysUser findUserByUsername(String username);

    Optional<SysUser> findUserById(Long userId);

    /** 外部入口只需检查原成员状态和登录版本，不加载口令。 */
    Optional<SysUser> findEntryMember(long userId);

    /** 同一条查询返回与登录版本匹配的有效成员和当前授权。 */
    Optional<LoginUser> current(long userId, long version);

    String loginIpDenylist();

    void recordLoginAudit(LoginAuditRecord record);

    void updateLoginInfo(Long userId, String loginIp, Date loginDate);

    boolean updatePassword(long userId, long version, String expectedHash, String encodedPassword);
}
