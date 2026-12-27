package com.app.web.controller.auth;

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

import com.app.common.core.domain.entity.SysUser;
import com.app.common.core.domain.model.LoginUser;
import com.app.common.core.service.UserDirectory;
import com.app.common.exception.user.BlackListException;
import com.app.common.exception.user.UserPasswordNotMatchException;
import com.app.core.web.service.SysLoginService;
import com.app.core.web.service.SysPasswordService;
import com.app.core.web.service.TokenService;

/**
 * 认证契约测试：standalone MockMvc，覆盖 standards/auth-contract.md v1 的响应形状。
 */
class AuthControllerContractTest
{
    private SysLoginService loginService;

    private TokenService tokenService;

    private UserDirectory userDirectory;

    private SysPasswordService passwordService;

    private MockMvc mockMvc;
    private org.mockito.MockedStatic<com.app.common.utils.MessageUtils> messages;

    @BeforeEach
    void setUp()
    {
        messages = org.mockito.Mockito.mockStatic(com.app.common.utils.MessageUtils.class);
        loginService = mock(SysLoginService.class);
        tokenService = mock(TokenService.class);
        userDirectory = mock(UserDirectory.class);
        passwordService = mock(SysPasswordService.class);
        mockMvc = MockMvcBuilders.standaloneSetup(
                new AuthController(loginService, tokenService, userDirectory, passwordService,
                        mock(com.app.core.security.handle.LogoutSuccessHandlerImpl.class),
                        mock(com.app.core.config.properties.SessionProperties.class)))
                .setControllerAdvice(new AuthControllerAdvice())
                .defaultRequest(get("/").requestAttr(com.app.core.security.filter.Credential.ATTRIBUTE,
                        new com.app.core.security.filter.Credential(false, null)))
                .build();
    }

    @AfterEach
    void clearSecurityContext()
    {
        messages.close();
        SecurityContextHolder.clearContext();
    }

    private LoginUser loginPrincipal()
    {
        SysUser user = new SysUser();
        user.setUserId(1L);
        user.setUserName("admin");
        var role = new com.app.common.core.domain.entity.SysRole();
        role.setRoleKey("admin");
        user.setRoles(List.of(role));
        return new LoginUser(1L, null, user, Set.of("system:user:list"));
    }

    private void loginAs(LoginUser loginUser)
    {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                loginUser, null, List.of(new SimpleGrantedAuthority("test"))));
    }

    @Test
    void loginReturnsContractShape() throws Exception
    {
        when(loginService.authenticate("admin", "password-123")).thenReturn(loginPrincipal());
        var issued = loginPrincipal();
        issued.setExpireTime(System.currentTimeMillis() + 1_800_000L);
        when(tokenService.issue(any(), any())).thenReturn(new TokenService.Issued(issued, "jwt-token"));
        when(tokenService.confirm(any(), eq(false), any())).thenReturn(1800L);
        mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"admin\",\"password\":\"password-123\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.access_token").value("jwt-token"))
                .andExpect(jsonPath("$.token_type").value("Bearer"))
                .andExpect(jsonPath("$.expires_in").value(1800))
                .andExpect(jsonPath("$.user.id").value(1))
                .andExpect(jsonPath("$.user.username").value("admin"))
                .andExpect(jsonPath("$.user.display_name").value("admin"))
                .andExpect(jsonPath("$.user.roles[0]").value("admin"))
                .andExpect(jsonPath("$.user.permissions[0]").value("system:user:list"));
    }

    @Test
    void loginMapsWrongPasswordTo401InvalidCredentials() throws Exception
    {
        when(loginService.authenticate(anyString(), anyString()))
                .thenThrow(new UserPasswordNotMatchException());

        mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"admin\",\"password\":\"wrong-password-1\"}"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.error.code").value("invalid_credentials"));
    }

    @Test
    void loginMapsBlacklistTo403AccountLocked() throws Exception
    {
        when(loginService.authenticate(anyString(), anyString()))
                .thenThrow(new BlackListException());

        mockMvc.perform(post("/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"username\":\"admin\",\"password\":\"wrong-password-1\"}"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error.code").value("account_locked"));
    }

    @Test
    void meUsesRequestPrincipalWithoutRenewal() throws Exception
    {
        LoginUser principal = loginPrincipal();
        loginAs(principal);
        when(tokenService.remaining(principal)).thenReturn(60L);
        mockMvc.perform(get("/auth/me"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.id").value(1))
                .andExpect(jsonPath("$.user.permissions[0]").value("system:user:list"))
                .andExpect(jsonPath("$.expires_in").isNumber());
        org.mockito.Mockito.verifyNoInteractions(userDirectory);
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
        principal.getUser().setPassword("verified");
        principal.getUser().setSessionVersion(7);
        when(passwordService.matches(any(SysUser.class), anyString())).thenReturn(true);
        when(userDirectory.updatePassword(eq(1L), eq(7L), eq("verified"), anyString())).thenReturn(true, false);

        mockMvc.perform(put("/auth/password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"old_password\":\"old-password-1\",\"new_password\":\"new-password-1\"}"))
                .andExpect(status().isNoContent());
        verify(userDirectory).updatePassword(eq(1L), eq(7L), eq("verified"), anyString());
        mockMvc.perform(put("/auth/password")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"old_password\":\"old-password-1\",\"new_password\":\"other-password-1\"}"))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.error.code").value("invalid_credentials"));
    }
}
