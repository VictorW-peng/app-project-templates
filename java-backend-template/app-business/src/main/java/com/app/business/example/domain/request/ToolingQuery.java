package com.app.business.example.domain.request;

import com.fasterxml.jackson.annotation.JsonProperty;

public record ToolingQuery(@JsonProperty("app_id") String appId, @JsonProperty("user_id") String userId,
        @JsonProperty("session_ref") String sessionRef, @JsonProperty("scope_ref") String scopeRef,
        @JsonProperty("run_id") String runId, @JsonProperty("invocation_id") String invocationId)
{
    @Override public String toString() { return "ToolingQuery"; }
}
