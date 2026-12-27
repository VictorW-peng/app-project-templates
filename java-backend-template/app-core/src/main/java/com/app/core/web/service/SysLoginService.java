package com.app.core.web.service;

import org.springframework.security.authentication.AuthenticationManager;
import org.springframework.security.authentication.BadCredentialsException;
import org.springframework.security.authentication.InternalAuthenticationServiceException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.stereotype.Component;
import com.app.common.core.domain.model.LoginUser;
import com.app.common.core.service.UserDirectory;
import com.app.common.exception.user.*;
import com.app.common.utils.ip.IpUtils;
import com.app.core.security.context.AuthenticationContextHolder;

@Component
public class SysLoginService
{
    private final AuthenticationManager authenticationManager;
    private final UserDirectory directory;
    private final com.app.common.config.XinjingSettings xj;

    public SysLoginService(AuthenticationManager authenticationManager, UserDirectory directory,
            com.app.common.config.XinjingSettings xj)
    {
        this.authenticationManager = authenticationManager;
        this.directory = directory;
        this.xj = xj;
    }

    public LoginUser authenticate(String username, String password)
    {
        if (IpUtils.isMatchedIp(directory.loginIpDenylist(), IpUtils.getIpAddr())) throw new BlackListException();
        var attempt = new UsernamePasswordAuthenticationToken(username, password);
        try
        {
            AuthenticationContextHolder.setContext(attempt);
            var principal = (LoginUser) authenticationManager.authenticate(attempt).getPrincipal();
            if (!xj.permitsPassword(principal.getUser())) throw new UserPasswordNotMatchException();
            return principal;
        }
        catch (BadCredentialsException e)
        {
            throw new UserPasswordNotMatchException();
        }
        catch (InternalAuthenticationServiceException e)
        {
            if (e.getCause() instanceof UserPasswordRetryLimitExceedException locked) throw locked;
            if (e.getCause() instanceof UserPasswordNotMatchException mismatch) throw mismatch;
            throw e;
        }
        finally
        {
            AuthenticationContextHolder.clearContext();
        }
    }
}
