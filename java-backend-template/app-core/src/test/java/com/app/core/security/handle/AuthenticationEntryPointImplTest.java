package com.app.core.security.handle;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.InsufficientAuthenticationException;

class AuthenticationEntryPointImplTest
{
    private final AuthenticationEntryPointImpl entryPoint = new AuthenticationEntryPointImpl();

    @Test
    void authEndpointsReceiveReal401WithContractBody() throws Exception
    {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/auth/me");
        request.setContextPath("/api");
        MockHttpServletResponse response = new MockHttpServletResponse();

        entryPoint.commence(request, response, new InsufficientAuthenticationException("missing token"));

        assertThat(response.getStatus()).isEqualTo(401);
        assertThat(response.getHeader("Cache-Control")).isEqualTo("no-store");
        assertThat(response.getContentAsString()).contains("\"code\":\"unauthenticated\"").contains("\"details\":null");
    }

    @Test
    void businessEndpointsKeepErrorCodeBodyButUseReal401() throws Exception
    {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/api/business/items");
        request.setContextPath("/api");
        MockHttpServletResponse response = new MockHttpServletResponse();

        entryPoint.commence(request, response, new InsufficientAuthenticationException("missing token"));

        assertThat(response.getStatus()).isEqualTo(401);
        assertThat(response.getHeader("Cache-Control")).isEqualTo("no-store");
        assertThat(response.getContentAsString()).contains("\"errorCode\":\"AUTH.UNAUTHORIZED\"").contains("\"code\":401");
    }
}
