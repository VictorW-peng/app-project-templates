package com.platform.core.web.service;

import jakarta.annotation.Resource;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.stereotype.Component;

import com.platform.common.constant.CacheConstants;
import com.platform.common.constant.Constants;
import com.platform.common.core.cache.CacheService;
import com.platform.common.core.domain.model.LoginUser;
import com.platform.common.core.service.UserDirectory;
import com.platform.common.exception.ServiceException;
import com.platform.common.error.CommonErrorCode;
import com.platform.common.exception.user.BlackListException;
import com.platform.common.exception.user.CaptchaException;
import com.platform.common.exception.user.CaptchaExpireException;
import com.platform.common.exception.user.UserNotExistsException;
import com.platform.common.exception.user.UserPasswordNotMatchException;
import com.platform.common.utils.DateUtils;
import com.platform.common.utils.MessageUtils;
import com.platform.common.utils.StringUtils;
import com.platform.common.utils.ip.IpUtils;
import com.platform.core.manager.AsyncManager;
import com.platform.core.manager.factory.AsyncFactory;
import com.platform.core.security.context.AuthenticationContextHolder;

/**
 * 登录校验：验证码、前置检查与凭据认证；令牌签发由调用方完成。
 *
 * @author platform
 */
@Component
public class SysLoginService
{
    @Resource
    private AuthenticationManager authenticationManager;

    @Autowired
    private CacheService cacheService;

    @Autowired
    private UserDirectory userDirectory;

    /**
     * 认证用户并返回登录主体；记录登录审计与最近登录信息。
     */
    public LoginUser authenticate(String username, String password, String code, String uuid)
    {
        // 验证码校验
        validateCaptcha(username, code, uuid);
        // 登录前置校验
        loginPreCheck(username, password);
        // 用户验证
        Authentication authentication;
        try
        {
            UsernamePasswordAuthenticationToken authenticationToken = new UsernamePasswordAuthenticationToken(username, password);
            AuthenticationContextHolder.setContext(authenticationToken);
            // 该方法会去调用UserDetailsServiceImpl.loadUserByUsername
            authentication = authenticationManager.authenticate(authenticationToken);
        }
        catch (Exception e)
        {
            if (e instanceof BadCredentialsException)
            {
                AsyncManager.me().execute(AsyncFactory.recordLogininfor(username, Constants.LOGIN_FAIL, MessageUtils.message("user.password.not.match")));
                throw new UserPasswordNotMatchException();
            }
            else
            {
                AsyncManager.me().execute(AsyncFactory.recordLogininfor(username, Constants.LOGIN_FAIL, e.getMessage()));
                throw new ServiceException(CommonErrorCode.LOGIN_FAILED, e.getMessage());
            }
        }
        finally
        {
            AuthenticationContextHolder.clearContext();
        }
        AsyncManager.me().execute(AsyncFactory.recordLogininfor(username, Constants.LOGIN_SUCCESS, MessageUtils.message("user.login.success")));
        LoginUser loginUser = (LoginUser) authentication.getPrincipal();
        recordLoginInfo(loginUser.getUserId());
        return loginUser;
    }

    /**
     * 校验验证码；开关由 UserDirectory 提供。
     */
    public void validateCaptcha(String username, String code, String uuid)
    {
        if (userDirectory.captchaEnabled())
        {
            String verifyKey = CacheConstants.CAPTCHA_CODE_KEY + StringUtils.nvl(uuid, "");
            String captcha = cacheService.getAndDelete(verifyKey);
            if (captcha == null)
            {
                AsyncManager.me().execute(AsyncFactory.recordLogininfor(username, Constants.LOGIN_FAIL, MessageUtils.message("user.jcaptcha.expire")));
                throw new CaptchaExpireException();
            }
            if (!code.equalsIgnoreCase(captcha))
            {
                AsyncManager.me().execute(AsyncFactory.recordLogininfor(username, Constants.LOGIN_FAIL, MessageUtils.message("user.jcaptcha.error")));
                throw new CaptchaException();
            }
        }
    }

    /**
     * 登录前置校验；长度边界遵循 standards/auth-contract.md v1。
     */
    public void loginPreCheck(String username, String password)
    {
        if (StringUtils.isEmpty(username) || StringUtils.isEmpty(password))
        {
            AsyncManager.me().execute(AsyncFactory.recordLogininfor(username, Constants.LOGIN_FAIL, MessageUtils.message("not.null")));
            throw new UserNotExistsException();
        }
        // 密码 8-256 位
        if (password.length() < 8 || password.length() > 256)
        {
            AsyncManager.me().execute(AsyncFactory.recordLogininfor(username, Constants.LOGIN_FAIL, MessageUtils.message("user.password.not.match")));
            throw new UserPasswordNotMatchException();
        }
        // 用户名 1-64 位
        if (username.length() < 1 || username.length() > 64)
        {
            AsyncManager.me().execute(AsyncFactory.recordLogininfor(username, Constants.LOGIN_FAIL, MessageUtils.message("user.password.not.match")));
            throw new UserPasswordNotMatchException();
        }
        // IP 黑名单校验
        String blackStr = userDirectory.loginIpDenylist();
        if (IpUtils.isMatchedIp(blackStr, IpUtils.getIpAddr()))
        {
            AsyncManager.me().execute(AsyncFactory.recordLogininfor(username, Constants.LOGIN_FAIL, MessageUtils.message("login.blocked")));
            throw new BlackListException();
        }
    }

    /**
     * 记录最近登录信息。
     */
    public void recordLoginInfo(Long userId)
    {
        userDirectory.updateLoginInfo(userId, IpUtils.getIpAddr(), DateUtils.getNowDate());
    }
}