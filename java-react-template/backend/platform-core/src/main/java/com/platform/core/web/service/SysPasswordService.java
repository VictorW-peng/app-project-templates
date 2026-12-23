package com.platform.core.web.service;

import java.util.concurrent.TimeUnit;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;
import com.platform.common.constant.CacheConstants;
import com.platform.common.core.domain.entity.SysUser;
import com.platform.common.core.cache.CacheService;
import com.platform.common.exception.user.UserPasswordNotMatchException;
import com.platform.common.exception.user.UserPasswordRetryLimitExceedException;
import com.platform.common.utils.SecurityUtils;
import com.platform.core.security.context.AuthenticationContextHolder;

/**
 * 登录密码方法
 * 
 * @author platform
 */
@Component
public class SysPasswordService
{
    @Autowired
    private CacheService cacheService;

    @Value(value = "${user.password.maxRetryCount}")
    private int maxRetryCount;

    @Value(value = "${user.password.lockTime}")
    private int lockTime;

    /**
     * 登录账户密码错误次数缓存键名
     * 
     * @param username 用户名
     * @return 缓存键key
     */
    private String getCacheKey(String username)
    {
        return CacheConstants.PWD_ERR_CNT_KEY + username;
    }

    public void validate(SysUser user)
    {
        Authentication usernamePasswordAuthenticationToken = AuthenticationContextHolder.getContext();
        String username = usernamePasswordAuthenticationToken.getName();
        String password = usernamePasswordAuthenticationToken.getCredentials().toString();

        Number retryCount = cacheService.getCacheObject(getCacheKey(username));

        if (retryCount == null)
        {
            retryCount = 0;
        }

        if (retryCount.longValue() >= maxRetryCount)
        {
            throw new UserPasswordRetryLimitExceedException(maxRetryCount, lockTime);
        }

        if (!matches(user, password))
        {
            long failures = cacheService.increment(getCacheKey(username), maxRetryCount,
                    lockTime, TimeUnit.MINUTES, true);
            if (failures > maxRetryCount)
            {
                throw new UserPasswordRetryLimitExceedException(maxRetryCount, lockTime);
            }
            throw new UserPasswordNotMatchException();
        }
        else
        {
            clearLoginRecordCache(username);
        }
    }

    public boolean matches(SysUser user, String rawPassword)
    {
        return SecurityUtils.matchesPassword(rawPassword, user.getPassword());
    }

    public void clearLoginRecordCache(String loginName)
    {
        cacheService.deleteObject(getCacheKey(loginName));
    }
}
