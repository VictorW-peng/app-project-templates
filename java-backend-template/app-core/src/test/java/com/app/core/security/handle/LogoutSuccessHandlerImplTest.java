package com.app.core.security.handle;

import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import com.app.common.core.service.AccessAudit;
import com.app.core.config.properties.SessionProperties;
import com.app.core.security.filter.Credential;
import com.app.core.web.service.TokenService;

class LogoutSuccessHandlerImplTest
{
    private final TokenService tokens = mock(TokenService.class);
    private final AccessAudit audit = mock(AccessAudit.class);
    private final LogoutSuccessHandlerImpl handler = new LogoutSuccessHandlerImpl(tokens,
            new SessionProperties("orders", "test", List.of("http://localhost"), "/orders/api", false), audit);
    private final MockHttpServletRequest request = new MockHttpServletRequest("POST", "/api/auth/logout");
    private final MockHttpServletResponse response = new MockHttpServletResponse();

    @Test
    void missingIsUnauthorized() throws Exception
    {
        handler.onLogoutSuccess(request, response, null);
        assertThat(response.getStatus()).isEqualTo(401);
        verifyNoInteractions(tokens, audit);
    }

    @Test
    void browserClearsOnlyItsOwnCookie() throws Exception
    {
        var credential = new Credential(true, "expired");
        request.setAttribute(Credential.ATTRIBUTE, credential);
        handler.onLogoutSuccess(request, response, null);
        verify(tokens).revoke(credential);
        assertThat(response.getStatus()).isEqualTo(204);
        assertThat(response.getHeader("Set-Cookie")).contains("app_session_orders_test=", "Max-Age=0",
                "Path=/orders/api", "HttpOnly", "SameSite=Lax");
    }

    @Test
    void bearerRevokesOnlyThisLogin() throws Exception
    {
        var credential = new Credential(false, "held");
        when(tokens.revoke(credential)).thenReturn(7L);
        request.setAttribute(Credential.ATTRIBUTE, credential);
        handler.onLogoutSuccess(request, response, null);
        verify(audit).signedOut(7L);
        assertThat(response.getStatus()).isEqualTo(204);
        assertThat(response.getHeader("Set-Cookie")).isNull();
    }

    @Test
    void cacheFailureNeverSignalsSuccess()
    {
        var credential = new Credential(true, "held");
        request.setAttribute(Credential.ATTRIBUTE, credential);
        when(tokens.revoke(credential)).thenThrow(new IllegalStateException());
        assertThatThrownBy(() -> handler.onLogoutSuccess(request, response, null)).isInstanceOf(IllegalStateException.class);
        verifyNoInteractions(audit);
        assertThat(response.getHeader("Set-Cookie")).isNull();
    }
}
