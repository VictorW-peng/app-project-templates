package com.platform.web.controller.auth;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import java.util.Optional;
import java.util.Set;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import com.platform.common.core.domain.entity.SysUser;
import com.platform.common.core.domain.model.LoginUser;
import com.platform.common.core.service.UserDirectory;
import com.platform.common.exception.user.BlackListException;
import com.platform.common.exception.user.CaptchaExpireException;
import com.platform.common.exception.user.UserPasswordNotMatchException;
import com.platform.core.web.service.CaptchaChallenge;
import com.platform.core.web.service.CaptchaChallengeService;
import com.platform.core.web.service.SysLoginService;
import com.platform.core.web.service.SysPasswordService;
import com.platform.core.web.service.TokenService;

/**
 * 认证契约测试：standalone MockMvc，覆盖 standards/auth-contract.md v1 的响应形状。
 */
class AuthControllerContractTest
{
    private SysLoginService loginService;

    private TokenService tokenService;

    private UserDirectory userDirectory;

    private SysPasswordService passwordService;

    private CaptchaChallengeService captchaService;

    private MockMvc mockMvc;

    @BeforeEach
    void setUp()
    {
        loginService = mock(SysLoginService.class);
        tokenService = mock(TokenService.class);
        userDirectory = mock(UserDirectory.class);
        passwordService = mock(SysPasswordService.class);
        captchaService = mock(CaptchaChallengeService.class);
        mockMvc = MockMvcBuilders.standaloneSetup(
                new AuthController(loginService, tokenService, userDirectory, passwordService, captchaService))
                .build();
    }

    @AfterEach
    void clearSecurityContext()
    {
        SecurityContextHolder.clearContext();
    }

    private LoginUser loginPrincipal()
    {
        SysUser user = new SysUser();
        user.setUserId(1L);
        user.setUserName("admin");
        return new LoginUser(1L, null, user, Set.of("system:user:list"));
    }

    private void loginAs(LoginUser loginUser)
    {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                loginUser, null, List.of(new SimpleGrantedAuthority("test"))));
    }

    @Test
    void captchaReportsNotRequired() throws Exception
    {
        when(userDirectory.captchaEnabled()).thenReturn(false);

        mockMvc.perform(get("/auth/captcha"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.captcha_required").value(false));
    }

    @Test
    void captchaReturnsImageAndIdWhenRequired() throws Exception
    {
        when(userDirectory.captchaEnabled()).thenReturn(true);
        when(captchaService.create()).thenReturn(new CaptchaChallenge("base64-image", "uuid-1"));

        mockMvc.perform(get("/auth/captcha"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.captcha_required").value(true))
                .andExpect(jsonPath("$.image").value("base64-image"))
                .andExpect(jsonPath("$.captcha_id").value("uuid-1"));
    }

    @Test
    void loginReturnsContractShape() throws Exception
    {
        when(loginService.authenticate("admin", "password-123", "1234", "uuid-1")).thenReturn(loginPrincipal());
        when(tokenService.createToken(any(LoginUser.class))).thenReturn("jwt-token");
        when(tokenService.getExpireMinutes()).thenReturn(30);
        when(userDirectory.captchaEnabled()).thenReturn(false);
        when(userDirectory.findRoleKeys(1L)).thenReturn(Set.of("admin"));

        mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"admin\",\"password\":\"password-123\",\"captcha\":\"1234\",\"captcha_id\":\"uuid-1\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.access_token").value("jwt-token"))
                .andExpect(jsonPath("$.token_type").value("Bearer"))
                .andExpect(jsonPath("$.expires_in").value(1800))
                .andExpect(jsonPath("$.captcha_required").value(false))
                .andExpect(jsonPath("$.user.id").value(1))
                .andExpect(jsonPath("$.user.username").value("admin"))
                .andExpect(jsonPath("$.user.display_name").value("admin"))
                .andExpect(jsonPath("$.user.roles[0]").value("admin"))
                .andExpect(jsonPath("$.user.permissions[0]").value("system:user:list"));
    }

    @Test
    void loginMapsWrongPasswordTo401InvalidCredentials() throws Exception
    {
        when(loginService.authenticate(anyString(), anyString(), any(), any()))
                .thenThrow(new UserPasswordNotMatchException());

        mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"admin\",\"password\":\"wrong-password-1\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("invalid_credentials"));
    }

    @Test
    void loginMapsExpiredCaptchaTo400() throws Exception
    {
        when(loginService.authenticate(anyString(), anyString(), any(), any()))
                .thenThrow(new CaptchaExpireException());

        mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"admin\",\"password\":\"wrong-password-1\",\"captcha\":\"0000\",\"captcha_id\":\"x\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("captcha_invalid"));
    }

    @Test
    void loginMapsBlacklistTo403AccountLocked() throws Exception
    {
        when(loginService.authenticate(anyString(), anyString(), any(), any()))
                .thenThrow(new BlackListException());

        mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"admin\",\"password\":\"wrong-password-1\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("account_locked"));
    }

    @Test
    void meReturnsContractShapeAndRefreshesPermissions() throws Exception
    {
        LoginUser principal = loginPrincipal();
        loginAs(principal);
        when(userDirectory.findPermissions(1L)).thenReturn(Set.of("system:user:list", "agent:run"));
        when(userDirectory.findRoleKeys(1L)).thenReturn(Set.of("admin"));

        mockMvc.perform(get("/auth/me"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.id").value(1))
                .andExpect(jsonPath("$.user.roles[0]").value("admin"))
                .andExpect(jsonPath("$.user.permissions.length()").value(2))
                .andExpect(jsonPath("$.user.permissions").value(org.hamcrest.Matchers.containsInAnyOrder("system:user:list", "agent:run")));
        verify(tokenService).refreshToken(principal);
    }

    @Test
    void passwordChangeVerifiesOldPassword() throws Exception
    {
        LoginUser principal = loginPrincipal();
        loginAs(principal);
        when(userDirectory.findUserById(1L)).thenReturn(Optional.of(principal.getUser()));
        when(passwordService.matches(any(SysUser.class), anyString())).thenReturn(false);

        mockMvc.perform(put("/auth/password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"old_password\":\"wrong-old-1\",\"new_password\":\"new-password-1\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("invalid_credentials"));
    }

    @Test
    void passwordChangeSucceedsAndEncodesNewPassword() throws Exception
    {
        LoginUser principal = loginPrincipal();
        loginAs(principal);
        when(userDirectory.findUserById(1L)).thenReturn(Optional.of(principal.getUser()));
        when(passwordService.matches(any(SysUser.class), anyString())).thenReturn(true);

        mockMvc.perform(put("/auth/password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"old_password\":\"old-password-1\",\"new_password\":\"new-password-1\"}"))
                .andExpect(status().isNoContent());
        verify(userDirectory).updatePassword(eq(1L), anyString());
    }
}
