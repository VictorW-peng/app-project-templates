package com.platform.web.controller.auth;

import java.io.IOException;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Set;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import com.platform.common.core.domain.entity.SysUser;
import com.platform.common.core.domain.model.LoginUser;
import com.platform.common.core.service.UserDirectory;
import com.platform.common.error.CommonErrorCode;
import com.platform.common.exception.ServiceException;
import com.platform.common.exception.user.BlackListException;
import com.platform.common.exception.user.CaptchaException;
import com.platform.common.exception.user.CaptchaExpireException;
import com.platform.common.exception.user.UserNotExistsException;
import com.platform.common.exception.user.UserPasswordNotMatchException;
import com.platform.common.exception.user.UserPasswordRetryLimitExceedException;
import com.platform.common.utils.SecurityUtils;
import com.platform.common.utils.StringUtils;
import com.platform.core.web.service.CaptchaChallenge;
import com.platform.core.web.service.CaptchaChallengeService;
import com.platform.core.web.service.SysLoginService;
import com.platform.core.web.service.SysPasswordService;
import com.platform.core.web.service.TokenService;
import com.platform.web.domain.request.auth.LoginRequest;
import com.platform.web.domain.request.auth.PasswordChangeRequest;

import jakarta.validation.Valid;

/**
 * 认证接口：实现 standards/auth-contract.md v1 的五个端点。
 * 错误形态为 {"error":{"code","message","details"}}，仅作用于本控制器。
 */
@RestController
public class AuthController
{
    private final SysLoginService loginService;

    private final TokenService tokenService;

    private final UserDirectory userDirectory;

    private final SysPasswordService passwordService;

    private final CaptchaChallengeService captchaService;

    public AuthController(SysLoginService loginService, TokenService tokenService, UserDirectory userDirectory,
            SysPasswordService passwordService, CaptchaChallengeService captchaService)
    {
        this.loginService = loginService;
        this.tokenService = tokenService;
        this.userDirectory = userDirectory;
        this.passwordService = passwordService;
        this.captchaService = captchaService;
    }

    /**
     * 查询登录验证码要求与挑战。
     */
    @GetMapping("/auth/captcha")
    public Map<String, Object> captcha() throws IOException
    {
        Map<String, Object> body = new LinkedHashMap<>();
        boolean required = userDirectory.captchaEnabled();
        body.put("captcha_required", required);
        if (!required)
        {
            return body;
        }
        CaptchaChallenge challenge = captchaService.create();
        body.put("image", challenge.imageBase64());
        body.put("captcha_id", challenge.captchaId());
        return body;
    }

    /**
     * 登录并直接返回令牌与当前用户。
     */
    @PostMapping("/auth/login")
    public ResponseEntity<Map<String, Object>> login(@Valid @RequestBody LoginRequest request)
    {
        LoginUser loginUser;
        try
        {
            loginUser = loginService.authenticate(request.username(), request.password(), request.captcha(),
                    request.captchaId());
        }
        catch (CaptchaException | CaptchaExpireException e)
        {
            return error(HttpStatus.BAD_REQUEST, "captcha_invalid", "验证码错误或已过期，请刷新后重试。");
        }
        catch (BlackListException | UserPasswordRetryLimitExceedException e)
        {
            return error(HttpStatus.FORBIDDEN, "account_locked", "登录已被拒绝，请稍后重试或联系管理员。");
        }
        catch (UserPasswordNotMatchException | UserNotExistsException e)
        {
            return error(HttpStatus.UNAUTHORIZED, "invalid_credentials", "用户名或密码不正确。");
        }
        catch (ServiceException e)
        {
            if (e.getErrorCode() == CommonErrorCode.LOGIN_FAILED)
            {
                return error(HttpStatus.UNAUTHORIZED, "invalid_credentials", e.getMessage());
            }
            return error(HttpStatus.INTERNAL_SERVER_ERROR, "internal_error", "服务暂不可用，请稍后重试。");
        }
        String token = tokenService.createToken(loginUser);
        return ResponseEntity.ok(loginBody(token, loginUser));
    }

    /**
     * 当前登录用户；同时作为服务间身份桥。
     */
    @GetMapping("/auth/me")
    public Map<String, Object> me()
    {
        LoginUser loginUser = SecurityUtils.getLoginUser();
        Set<String> permissions = userDirectory.findPermissions(loginUser.getUserId());
        if (!loginUser.getPermissions().equals(permissions))
        {
            loginUser.setPermissions(permissions);
            tokenService.refreshToken(loginUser);
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("user", userMap(loginUser));
        return body;
    }

    /**
     * 修改当前用户密码。
     */
    @PutMapping("/auth/password")
    public ResponseEntity<Map<String, Object>> changePassword(@Valid @RequestBody PasswordChangeRequest request)
    {
        LoginUser loginUser = SecurityUtils.getLoginUser();
        SysUser user = userDirectory.findUserById(loginUser.getUserId()).orElse(null);
        if (user == null || !passwordService.matches(user, request.oldPassword()))
        {
            return error(HttpStatus.UNAUTHORIZED, "invalid_credentials", "旧密码不正确");
        }
        userDirectory.updatePassword(loginUser.getUserId(), SecurityUtils.encryptPassword(request.newPassword()));
        return ResponseEntity.noContent().build();
    }

    private Map<String, Object> loginBody(String token, LoginUser loginUser)
    {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("access_token", token);
        body.put("token_type", "Bearer");
        body.put("expires_in", tokenService.getExpireMinutes() * 60L);
        body.put("captcha_required", userDirectory.captchaEnabled());
        body.put("user", userMap(loginUser));
        return body;
    }

    private Map<String, Object> userMap(LoginUser loginUser)
    {
        Map<String, Object> user = new LinkedHashMap<>();
        user.put("id", loginUser.getUserId());
        user.put("username", loginUser.getUsername());
        String displayName = loginUser.getUser() != null ? loginUser.getUser().getNickName() : null;
        user.put("display_name", StringUtils.isNotEmpty(displayName) ? displayName : loginUser.getUsername());
        user.put("roles", userDirectory.findRoleKeys(loginUser.getUserId()));
        user.put("permissions", loginUser.getPermissions());
        return user;
    }

    private ResponseEntity<Map<String, Object>> error(HttpStatus status, String code, String message)
    {
        Map<String, Object> detail = new LinkedHashMap<>();
        detail.put("code", code);
        detail.put("message", StringUtils.isNotEmpty(message) ? message : "认证失败");
        detail.put("details", null);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("error", detail);
        return ResponseEntity.status(status).body(body);
    }
}
