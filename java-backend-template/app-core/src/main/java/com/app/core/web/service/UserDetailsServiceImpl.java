package com.app.core.web.service;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.stereotype.Service;

import com.app.common.core.domain.entity.SysUser;
import com.app.common.core.domain.model.LoginUser;
import com.app.common.core.service.UserDirectory;

/**
 * 用户验证处理：只依赖 UserDirectory 端口，不感知 system 模块。
 *
 * @author app
 */
@Service
public class UserDetailsServiceImpl implements UserDetailsService
{
    @Autowired
    private UserDirectory userDirectory;

    @Autowired
    private SysPasswordService passwordService;

    @Autowired
    private com.app.common.config.XinjingSettings xj;

    @Override
    public UserDetails loadUserByUsername(String username) throws UsernameNotFoundException
    {
        SysUser user = userDirectory.findUserByUsername(username);
        if (!xj.permitsPassword(user) || !"0".equals(user.getDelFlag()) || !"0".equals(user.getStatus()))
            throw new UsernameNotFoundException("Invalid credentials");
        passwordService.validate(user);
        // 验密主体只供 AuthenticationManager 使用，签发时按这个版本查询授权。
        return new LoginUser(user.getUserId(), user.getDeptId(), user, java.util.Set.of());
    }
}
