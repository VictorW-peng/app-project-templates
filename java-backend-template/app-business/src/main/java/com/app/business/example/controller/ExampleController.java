package com.app.business.example.controller;

import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import com.app.business.example.assembler.ExampleAssembler;
import com.app.business.example.domain.vo.ExampleList;
import com.app.business.example.service.ExampleService;
import com.app.common.core.domain.AjaxResult;
import com.app.common.core.service.AccessAudit;
import com.app.common.utils.SecurityUtils;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;

@RestController
public class ExampleController
{
    private final ExampleService service;

    private final AccessAudit audit;

    public ExampleController(ExampleService service, AccessAudit audit)
    {
        this.service = service;
        this.audit = audit;
    }

    @GetMapping(value = "/business/example", produces = "application/json")
    @PreAuthorize("@ss.hasPermi('business:example:query')")
    @ApiResponse(responseCode = "200", description = "产线工装台账",
            content = @Content(schema = @Schema(implementation = ExampleList.ExampleResponse.class)))
    public AjaxResult example()
    {
        var result = ExampleAssembler.toList(service.list());
        audit.success(SecurityUtils.getUserId(), "business:example:query", null, "");
        return AjaxResult.success(result);
    }
}
