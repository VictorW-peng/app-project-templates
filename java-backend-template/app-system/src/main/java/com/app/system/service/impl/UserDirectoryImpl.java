package com.app.system.service.impl;

import java.util.Date;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.Optional;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import com.app.common.annotation.DataSource;
import com.app.common.enums.DataSourceType;
import com.app.common.core.service.AccessAudit;

import com.app.common.constant.Constants;
import com.app.common.core.domain.entity.SysRole;
import com.app.common.core.domain.entity.SysUser;
import com.app.common.core.domain.model.LoginAuditRecord;
import com.app.common.core.domain.model.LoginUser;
import com.app.common.core.service.UserDirectory;
import com.app.common.utils.ip.AddressUtils;
import com.app.system.domain.SysLogininfor;
import com.app.system.mapper.SysUserMapper;
import com.app.system.service.ISysLogininforService;
import com.app.system.service.ISysUserService;

/**
 * 用户目录默认实现：登录认证所需的最小用户与权限查询，
 * IP 黑名单来自环境变量，登录审计只写 sys_logininfor。
 */
@Component
@DataSource(DataSourceType.MASTER)
public class UserDirectoryImpl implements UserDirectory
{
    private final ISysUserService userService;
    private final SysUserMapper users;
    private final ISysLogininforService logininforService;
    private final AccessAudit audit;

    public UserDirectoryImpl(ISysUserService userService, SysUserMapper users,
            ISysLogininforService logininforService, AccessAudit audit)
    {
        this.userService = userService;
        this.users = users;
        this.logininforService = logininforService;
        this.audit = audit;
    }

    @Value("${AUTH_IP_DENYLIST:}")
    private String loginIpDenylist;

    @Override
    public SysUser findUserByUsername(String username)
    {
        return userService.selectUserByUserName(username);
    }

    @Override
    public Optional<SysUser> findUserById(Long userId)
    {
        return Optional.ofNullable(userService.selectUserById(userId));
    }

    @Override
    public Optional<SysUser> findEntryMember(long userId)
    {
        return Optional.ofNullable(users.entryMember(userId));
    }

    @Override
    public Optional<LoginUser> current(long userId, long version)
    {
        var grants = users.current(userId, version);
        if (grants.isEmpty()) return Optional.empty();
        var row = grants.get(0);
        SysUser user = new SysUser();
        user.setUserId(userId);
        user.setUserName(row.username());
        user.setNickName(row.name());
        user.setDeptId(row.deptId());
        user.setSessionVersion(version);
        var roles = new LinkedHashMap<Long, SysRole>();
        var permissions = new LinkedHashSet<String>();
        for (var grant : grants)
        {
            if (grant.roleId() == null) continue;
            roles.computeIfAbsent(grant.roleId(), id -> {
                SysRole role = new SysRole();
                role.setRoleId(id);
                role.setRoleKey(grant.roleKey());
                return role;
            });
            if (grant.permission() != null) permissions.add(grant.permission());
        }
        if (user.isAdmin() && roles.containsKey(1L))
        {
            permissions.clear();
            permissions.add(Constants.ALL_PERMISSION);
        }
        user.setRoles(java.util.List.copyOf(roles.values()));
        return Optional.of(new LoginUser(userId, user.getDeptId(), user, permissions));
    }

    @Override
    public String loginIpDenylist()
    {
        return loginIpDenylist;
    }

    @Override
    public void recordLoginAudit(LoginAuditRecord record)
    {
        SysLogininfor logininfor = new SysLogininfor();
        logininfor.setUserName(record.username());
        logininfor.setIpaddr(record.ip());
        logininfor.setLoginLocation(AddressUtils.getRealAddressByIP(record.ip()));
        logininfor.setBrowser(record.browser());
        logininfor.setOs(record.os());
        logininfor.setMsg(record.message());
        logininfor.setStatus(record.success() ? Constants.SUCCESS : Constants.FAIL);
        logininforService.insertLogininfor(logininfor);
    }

    @Override
    public void updateLoginInfo(Long userId, String loginIp, Date loginDate)
    {
        userService.updateLoginInfo(userId, loginIp, loginDate);
    }

    @Override
    @Transactional
    public boolean updatePassword(long userId, long version, String expectedHash, String encodedPassword)
    {
        if (users.changePassword(userId, version, expectedHash, encodedPassword) != 1) return false;
        audit.success(userId, "password", userId, "");
        return true;
    }
}
