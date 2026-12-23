package com.platform.web.controller.auth;

import static org.mockito.Mockito.mock;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import com.platform.common.core.service.UserDirectory;
import com.platform.core.web.service.CaptchaChallengeService;
import com.platform.core.web.service.SysLoginService;
import com.platform.core.web.service.SysPasswordService;
import com.platform.core.web.service.TokenService;

/**
 * 认证端点参数校验错误按契约返回 400 invalid_request，而不是全局 AjaxResult 的 HTTP 200。
 */
class AuthControllerAdviceTest
{
    private MockMvc mockMvc;

    @BeforeEach
    void setUp()
    {
        mockMvc = MockMvcBuilders.standaloneSetup(new AuthController(mock(SysLoginService.class), mock(TokenService.class),
                mock(UserDirectory.class), mock(SysPasswordService.class), mock(CaptchaChallengeService.class)))
                .setControllerAdvice(new AuthControllerAdvice())
                .build();
    }

    @Test
    void validationFailuresUseTheContract400Shape() throws Exception
    {
        mockMvc.perform(post("/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content("{\"username\":\"admin\",\"password\":\"short\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("invalid_request"))
                .andExpect(jsonPath("$.error.details[0].field").value("password"));
    }

    @Test
    void malformedJsonUsesTheContract400Shape() throws Exception
    {
        mockMvc.perform(post("/auth/login").contentType(MediaType.APPLICATION_JSON).content("{not json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error.code").value("invalid_request"));
    }
}
