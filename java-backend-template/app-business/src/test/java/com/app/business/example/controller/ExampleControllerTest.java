package com.app.business.example.controller;

import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import com.app.business.example.assembler.ExampleAssembler;
import com.app.business.example.service.ExampleService;
import com.app.common.core.domain.model.LoginUser;
import com.app.common.core.service.AccessAudit;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

class ExampleControllerTest
{
    @AfterEach
    void clear() { SecurityContextHolder.clearContext(); }

    @Test
    void internalProjectionUsesStructuredStatusAndOnlyPublicToolFields()
    {
        var item = new com.app.business.example.domain.Tooling(9, "替换治具", "库房", "在用", "保管人");
        var unused = new com.app.business.example.domain.Tooling(10, "在用", "在用", "备用", "在用");
        assertThat(ExampleAssembler.inUse(List.of(unused, item)).items()).containsExactly(
                new com.app.business.example.domain.vo.InUseTooling.Item(9, "替换治具"));
        assertThat(ExampleAssembler.inUse(List.of(unused)).items()).isEmpty();
    }

    @Test
    void mapsOnlyReadOnlyItemsAndAuditsActor() throws Exception
    {
        String permission = "business:example:query";
        assertThat(ExampleController.class.getMethod("example").getAnnotation(PreAuthorize.class).value())
                .isEqualTo("@ss.hasPermi('" + permission + "')");
        var principal = new LoginUser(8L, null, null, Set.of(permission));
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
        AccessAudit audit = mock(AccessAudit.class);
        MockMvcBuilders.standaloneSetup(new ExampleController(new ExampleService(), audit)).build()
                .perform(get("/business/example")).andExpect(status().isOk())
                .andExpect(jsonPath("$.code").value(200)).andExpect(jsonPath("$.data.items.length()").value(3))
                .andExpect(jsonPath("$.data.items[0].title").value("晶圆载具定位治具"))
                .andExpect(jsonPath("$.data.items[0].description").value("一号洁净间 A 区 · 在用 · 周琳"))
                .andExpect(jsonPath("$.data.items[1].title").value("封装引线框架压块"))
                .andExpect(jsonPath("$.data.items[2].title").value("测试插座校准治具"))
                .andExpect(jsonPath("$.data.items[0].custodian").doesNotExist());
        verify(audit).success(8L, permission, null, "");
        assertThat(ExampleAssembler.toList(List.of()).items()).isEmpty();
    }
}
