package com.app.web.controller.auth;

import java.io.IOException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import com.app.common.core.service.UserDirectory;
import com.app.common.error.CommonErrorCode;
import com.app.common.exception.ServiceException;
import com.app.common.exception.user.UserPasswordNotMatchException;
import com.app.common.utils.SecurityUtils;
import com.app.core.config.properties.SessionProperties;
import com.app.core.security.filter.Credential;
import com.app.core.security.handle.LogoutSuccessHandlerImpl;
import com.app.core.web.service.*;
import com.app.web.domain.auth.AuthViews;
import com.app.web.domain.auth.AuthViews.*;
import com.app.web.domain.request.auth.LoginRequest;
import com.app.web.domain.request.auth.PasswordChangeRequest;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;

@RestController
public class AuthController
{
    private final SysLoginService loginService;
    private final TokenService tokens;
    private final UserDirectory directory;
    private final SysPasswordService passwords;
    private final LogoutSuccessHandlerImpl logout;
    private final SessionProperties settings;

    public AuthController(SysLoginService loginService, TokenService tokens, UserDirectory directory,
            SysPasswordService passwords, LogoutSuccessHandlerImpl logout,
            SessionProperties settings)
    {
        this.loginService = loginService;
        this.tokens = tokens;
        this.directory = directory;
        this.passwords = passwords;
        this.logout = logout;
        this.settings = settings;
    }

    @ApiResponse(responseCode = "200", description = "网页仅设置 HttpOnly Cookie，API 仅返回 Bearer",
            content = @Content(mediaType = "application/json", schema = @Schema(oneOf = {BrowserLogin.class, ApiLogin.class})))
    @PostMapping("/auth/login")
    public ResponseEntity<?> login(@Valid @RequestBody LoginRequest body, HttpServletRequest request)
    {
        var credential = (Credential) request.getAttribute(Credential.ATTRIBUTE);
        if (credential == null) throw new ServiceException(CommonErrorCode.FORBIDDEN);
        var verified = loginService.authenticate(body.username(), body.password());
        request.setAttribute(Credential.VERIFIED_MEMBER, verified.getUserId());
        var issued = tokens.issue(verified, credential);
        long remaining = tokens.confirm(issued, credential.browser(), com.app.common.utils.ip.IpUtils.getIpAddr());
        var user = AuthViews.user(issued.user());
        return credential.browser()
                ? ResponseEntity.ok().header("Set-Cookie", settings.cookie(issued.token(), remaining))
                        .body(new BrowserLogin(user, remaining))
                : ResponseEntity.ok(new ApiLogin(user, remaining, issued.token(), "Bearer"));
    }

    @GetMapping("/auth/me")
    public Me me()
    {
        var principal = SecurityUtils.getLoginUser();
        long remaining = tokens.remaining(principal);
        if (remaining <= 0) throw new ServiceException(CommonErrorCode.UNAUTHORIZED);
        return new Me(AuthViews.user(principal), remaining);
    }

    @PostMapping("/auth/logout")
    @ApiResponse(responseCode = "204", description = "撤销本次登录", content = @Content)
    public void logout(HttpServletRequest request, HttpServletResponse response) throws IOException
    {
        logout.onLogoutSuccess(request, response, SecurityUtils.getAuthentication());
    }

    @ApiResponse(responseCode = "204", description = "改密成功", content = @Content)
    @PutMapping("/auth/password")
    public ResponseEntity<Void> changePassword(@Valid @RequestBody PasswordChangeRequest body)
    {
        long id = SecurityUtils.getUserId();
        var user = directory.findUserById(id).orElseThrow(UserPasswordNotMatchException::new);
        if (!passwords.matches(user, body.oldPassword())) throw new UserPasswordNotMatchException();
        if (!directory.updatePassword(id, SecurityUtils.getLoginUser().getUser().getSessionVersion(),
                user.getPassword(), SecurityUtils.encryptPassword(body.newPassword())))
            throw new UserPasswordNotMatchException();
        return ResponseEntity.noContent().build();
    }
}
