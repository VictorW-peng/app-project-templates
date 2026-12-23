package com.platform.system.service.impl;

import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.util.CollectionUtils;

import com.platform.common.constant.Constants;
import com.platform.common.constant.UserConstants;
import com.platform.common.core.domain.entity.SysRole;
import com.platform.common.core.domain.entity.SysUser;
import com.platform.common.core.domain.model.LoginAuditRecord;
import com.platform.common.core.service.UserDirectory;
import com.platform.common.utils.StringUtils;
import com.platform.common.utils.ip.AddressUtils;
import com.platform.system.domain.SysLogininfor;

import com.platform.system.service.ISysLogininforService;
import com.platform.system.service.ISysMenuService;
import com.platform.system.service.ISysRoleService;
import com.platform.system.service.ISysUserService;

/**
 * 用户目录默认实现：登录认证所需的最小用户与权限查询，
 * 验证码开关与 IP 黑名单改为环境变量，登录审计只写 sys_logininfor。
 */
@Component
public class UserDirectoryImpl implements UserDirectory
{
    @Autowired
    private ISysUserService userService;

    @Autowired
    private ISysRoleService roleService;

    @Autowired
    private ISysMenuService menuService;

    @Autowired
    private ISysLogininforService logininforService;

    @Value("${AUTH_CAPTCHA_ENABLED:true}")
    private boolean captchaEnabled;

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
    public Set<String> findRoleKeys(Long userId)
    {
        Set<String> roles = new HashSet<>();
        SysUser user = userService.selectUserById(userId);
        if (user == null)
        {
            return roles;
        }
        if (user.isAdmin())
        {
            roles.add(Constants.SUPER_ADMIN);
        }
        else
        {
            roles.addAll(roleService.selectRolePermissionByUserId(userId));
        }
        return roles;
    }

    @Override
    public Set<String> findPermissions(Long userId)
    {
        Set<String> perms = new HashSet<>();
        SysUser user = userService.selectUserById(userId);
        if (user == null)
        {
            return perms;
        }
        if (user.isAdmin())
        {
            perms.add(Constants.ALL_PERMISSION);
            return perms;
        }
        List<SysRole> roles = user.getRoles();
        if (!CollectionUtils.isEmpty(roles))
        {
            for (SysRole role : roles)
            {
                if (StringUtils.equals(role.getStatus(), UserConstants.ROLE_NORMAL) && !role.isAdmin())
                {
                    Set<String> rolePerms = menuService.selectMenuPermsByRoleId(role.getRoleId());
                    role.setPermissions(rolePerms);
                    perms.addAll(rolePerms);
                }
            }
        }
        else
        {
            perms.addAll(menuService.selectMenuPermsByUserId(userId));
        }
        return perms;
    }

    @Override
    public boolean captchaEnabled()
    {
        return captchaEnabled;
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
    public boolean updatePassword(Long userId, String encodedPassword)
    {
        return userService.resetUserPwd(userId, encodedPassword) > 0;
    }
}
