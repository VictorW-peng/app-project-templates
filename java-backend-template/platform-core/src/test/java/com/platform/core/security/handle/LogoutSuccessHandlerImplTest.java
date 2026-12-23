package com.platform.core.security.handle;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ScheduledThreadPoolExecutor;

import org.junit.jupiter.api.Test;
import org.mockito.MockedStatic;
import org.mockito.Mockito;
import org.springframework.context.MessageSource;
import org.springframework.context.support.StaticMessageSource;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import com.platform.common.core.domain.entity.SysUser;
import com.platform.common.core.domain.model.LoginUser;
import com.platform.common.utils.spring.SpringUtils;
import com.platform.core.web.service.TokenService;

class LogoutSuccessHandlerImplTest
{
    private final TokenService tokenService = mock(TokenService.class);

    private final LogoutSuccessHandlerImpl handler = new LogoutSuccessHandlerImpl();

    LogoutSuccessHandlerImplTest()
    {
        ReflectionTestUtils.setField(handler, "tokenService", tokenService);
    }

    @Test
    void logoutWithoutTokenReturnsContract401() throws Exception
    {
        when(tokenService.getLoginUser(any())).thenReturn(null);
        MockHttpServletResponse response = new MockHttpServletResponse();

        handler.onLogoutSuccess(new MockHttpServletRequest("POST", "/api/auth/logout"), response, null);

        assertThat(response.getStatus()).isEqualTo(401);
        assertThat(response.getContentAsString()).contains("\"code\":\"unauthenticated\"");
        verify(tokenService, never()).delLoginUser(any());
    }

    @Test
    void logoutWithTokenRevokesTokenAndReturns204() throws Exception
    {
        SysUser user = new SysUser();
        user.setUserName("admin");
        LoginUser loginUser = new LoginUser(1L, 100L, user, Set.of());
        loginUser.setToken("token-123");
        when(tokenService.getLoginUser(any())).thenReturn(loginUser);
        ScheduledThreadPoolExecutor executor = new ScheduledThreadPoolExecutor(1);
        StaticMessageSource messages = new StaticMessageSource();
        messages.addMessage("user.logout.success", Locale.ROOT, "退出成功");
        messages.setUseCodeAsDefaultMessage(true);
        MockHttpServletResponse response = new MockHttpServletResponse();

        try (MockedStatic<SpringUtils> spring = Mockito.mockStatic(SpringUtils.class))
        {
            spring.when(() -> SpringUtils.getBean("scheduledExecutorService")).thenReturn(executor);
            spring.when(() -> SpringUtils.getBean(MessageSource.class)).thenReturn(messages);
            MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/auth/logout");
            request.addHeader("Authorization", "Bearer token-123");
            RequestContextHolder.setRequestAttributes(new ServletRequestAttributes(request));
            handler.onLogoutSuccess(request, response, null);
        }
        finally
        {
            RequestContextHolder.resetRequestAttributes();
            executor.shutdownNow();
        }

        assertThat(response.getStatus()).isEqualTo(204);
        assertThat(response.getContentAsString()).isEmpty();
        verify(tokenService).delLoginUser("token-123");
    }

    @Test
    void logoutWithRevokedTokenIsIdempotentAndReturns204() throws Exception
    {
        when(tokenService.getLoginUser(any())).thenReturn(null);
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/auth/logout");
        request.addHeader("Authorization", "Bearer revoked-token");
        MockHttpServletResponse response = new MockHttpServletResponse();

        handler.onLogoutSuccess(request, response, null);

        assertThat(response.getStatus()).isEqualTo(204);
        assertThat(response.getContentAsString()).isEmpty();
        verify(tokenService, never()).delLoginUser(any());
    }
}
