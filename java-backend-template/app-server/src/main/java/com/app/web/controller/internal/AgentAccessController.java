package com.app.web.controller.internal;

import java.util.List;
import java.util.Map;
import java.util.Set;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import com.app.business.example.service.ToolingAccess;
import com.app.common.core.service.AgentAccess;
import com.app.common.core.service.AgentAccess.Call;
import com.app.common.core.service.AgentFailure;
import com.app.common.utils.SecurityUtils;
import com.app.core.web.service.AgentBridge;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import io.swagger.v3.oas.annotations.Hidden;

@Hidden
@RestController
@ConditionalOnProperty(name = "app.agent-bridge.enabled", havingValue = "true")
@PreAuthorize("hasAuthority('AGENT_SERVICE')")
@RequestMapping(consumes = "application/json", produces = "application/json")
public class AgentAccessController
{
    private final AgentBridge bridge;

    public AgentAccessController(AgentBridge bridge)
    {
        this.bridge = bridge;
    }

    public record Resolve(@JsonProperty("app_id") String appId, String method) {}
    public record Login(@JsonProperty("user_id") String userId, @JsonProperty("session_ref") String reference)
    {
        @Override public String toString() { return "Login"; }
    }

    public record Decide(@JsonProperty("app_id") String appId, @JsonProperty("user_id") String userId,
            @JsonProperty("session_ref") String reference, Map<String, Object> target)
    {
        @Override public String toString() { return "Decide"; }
    }

    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record Permit(boolean allowed, @JsonProperty("scope_ref") String scope) {}

    @PostMapping(AgentBridge.RESOLVE)
    public Login resolve(@RequestBody Resolve query, HttpServletRequest request, HttpServletResponse response,
            @RequestAttribute(Call.ATTRIBUTE) Call call)
    {
        var verified = bridge.resolve(query.appId(), query.method(), request);
        call.correlate(request, response, verified.reference(), null, null);
        call.identify(verified.user());
        call.record(200);
        return new Login(verified.user().getUserId().toString(), verified.reference());
    }

    @PostMapping(AgentBridge.DECIDE)
    public Permit decide(@RequestBody Decide query, HttpServletRequest request, HttpServletResponse response,
            @RequestAttribute(Call.ATTRIBUTE) Call call)
    {
        var target = query.target();
        if (target == null) throw AgentFailure.invalid();
        call.correlate(request, response, query.reference(), target.get("run_id") instanceof String run ? run : null, null);
        var user = bridge.current(query.appId(), query.userId(), query.reference());
        call.identify(user);
        if (!(target.get("kind") instanceof String kind)) throw AgentFailure.denied();
        switch (kind)
        {
            case "app", "agent" -> {
                if (target.size() != 1 || kind.equals("agent")
                        && !SecurityUtils.hasPermi(user.getPermissions(), "business:agent:use")) throw AgentFailure.denied();
            }
            case "tool", "reuse" -> {
                checkTool(kind, target);
                ToolingAccess.require(user, kind.equals("tool") ? ToolingAccess.SCOPE : target.get("scope_ref"));
            }
            default -> throw AgentFailure.denied();
        }
        call.record(200);
        return new Permit(true, kind.equals("tool") ? ToolingAccess.SCOPE : null);
    }

    private static void checkTool(String kind, Map<String, Object> target)
    {
        if (!"model".equals(target.get("initiator")) || !(target.get("run_id") instanceof String run)
                || !AgentAccess.correlation(run)) throw AgentFailure.denied();
        if (kind.equals("tool"))
        {
            if (!target.keySet().equals(Set.of("kind", "source", "initiator", "run_id", "arguments"))
                    || !ToolingAccess.SOURCE.equals(target.get("source")) || !Map.of().equals(target.get("arguments")))
                throw AgentFailure.denied();
        }
        else if (!target.keySet().equals(Set.of("kind", "source", "initiator", "run_id", "origin_run_id", "scope_ref"))
                || !(target.get("source") instanceof List<?> source) || source.size() != 4 || !"tool".equals(source.get(0))
                || !ToolingAccess.SOURCE.equals(source.subList(1, 4))
                || !(target.get("origin_run_id") instanceof String origin) || !AgentAccess.correlation(origin))
            throw AgentFailure.denied();
    }
}
