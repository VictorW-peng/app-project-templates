package com.app.business.example.controller;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import com.app.business.example.assembler.ExampleAssembler;
import com.app.business.example.domain.request.ToolingQuery;
import com.app.business.example.domain.vo.InUseTooling;
import com.app.business.example.service.ExampleService;
import com.app.business.example.service.ToolingAccess;
import com.app.common.core.service.AgentAccess;
import com.app.common.core.service.AgentFailure;
import io.swagger.v3.oas.annotations.Hidden;

@Hidden
@RestController
@ConditionalOnProperty(name = "app.agent-bridge.enabled", havingValue = "true")
public class InternalToolingController
{
    private final AgentAccess access;
    private final ExampleService service;

    public InternalToolingController(AgentAccess access, ExampleService service)
    {
        this.access = access;
        this.service = service;
    }

    @PreAuthorize("hasAuthority('AGENT_SERVICE')")
    @PostMapping(value = "/internal/agent/v1/tooling/in-use", consumes = "application/json", produces = "application/json")
    public InUseTooling list(@RequestBody ToolingQuery query, HttpServletRequest request, HttpServletResponse response,
            @RequestAttribute(AgentAccess.Call.ATTRIBUTE) AgentAccess.Call call)
    {
        call.correlate(request, response, query.sessionRef(), query.runId(), query.invocationId());
        var user = access.current(query.appId(), query.userId(), query.sessionRef());
        call.identify(user);
        if (!AgentAccess.correlation(query.runId()) || !AgentAccess.correlation(query.invocationId()))
            throw AgentFailure.invalid();
        ToolingAccess.require(user, query.scopeRef());
        var result = ExampleAssembler.inUse(service.list());
        call.record(200);
        return result;
    }
}
