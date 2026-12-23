package com.platform.business;

import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.context.annotation.ComponentScan;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.FilterType;
import org.springframework.mock.web.MockServletContext;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.AuthenticationCredentialsNotFoundException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.context.support.AnnotationConfigWebApplicationContext;
import org.springframework.web.servlet.config.annotation.EnableWebMvc;
import com.platform.common.core.controller.BaseController;
import io.swagger.v3.oas.annotations.Operation;

class BusinessControllerBoundaryTest
{
    private AnnotationConfigWebApplicationContext context;

    @BeforeEach
    void setUp()
    {
        context = new AnnotationConfigWebApplicationContext();
        context.setServletContext(new MockServletContext());
        context.register(WebConfiguration.class);
        context.refresh();
    }

    @AfterEach
    void tearDown()
    {
        SecurityContextHolder.clearContext();
        context.close();
    }

    @Test
    void discoversBusinessControllerAndServesAuthorizedRequest() throws Exception
    {
        authenticate("business:probe:query");
        MockMvcBuilders.webAppContextSetup(context).build()
                .perform(get("/business/_module-probe"))
                .andExpect(status().isOk())
                .andExpect(content().string("business"));
    }

    @Test
    void retainsMethodPermissionChecks()
    {
        ProbeController controller = context.getBean(ProbeController.class);
        assertThatThrownBy(controller::read).isInstanceOf(AuthenticationCredentialsNotFoundException.class);
        authenticate("business:other:query");
        assertThatThrownBy(controller::read).isInstanceOf(AccessDeniedException.class);
    }

    private void authenticate(String authority)
    {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("tester", null,
                        List.of(new SimpleGrantedAuthority(authority))));
    }

    @Configuration(proxyBeanMethods = false)
    @EnableWebMvc
    @EnableMethodSecurity
    @ComponentScan(basePackageClasses = BusinessControllerBoundaryTest.class, useDefaultFilters = false,
            includeFilters = @ComponentScan.Filter(type = FilterType.ASSIGNABLE_TYPE, classes = ProbeController.class))
    static class WebConfiguration
    {
    }

    // Test-only HTTP boundary: no production endpoint, database, or platform service is created.
    @RestController
    public static class ProbeController extends BaseController
    {
        @Operation(summary = "Business module wiring probe")
        @PreAuthorize("hasAuthority('business:probe:query')")
        @GetMapping("/business/_module-probe")
        public String read()
        {
            return "business";
        }
    }
}
