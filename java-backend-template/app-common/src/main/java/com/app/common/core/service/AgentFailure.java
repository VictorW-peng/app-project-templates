package com.app.common.core.service;

/** 内部协议错误不携带请求值或异常原文。 */
public final class AgentFailure extends RuntimeException
{
    public final int status;

    private AgentFailure(int status, String code)
    {
        super(code);
        this.status = status;
    }

    public static AgentFailure invalid() { return new AgentFailure(400, "invalid_request"); }
    public static AgentFailure expired() { return new AgentFailure(401, "unauthenticated"); }
    public static AgentFailure origin() { return new AgentFailure(403, "origin_denied"); }
    public static AgentFailure denied() { return new AgentFailure(403, "access_denied"); }
    public static AgentFailure service() { return new AgentFailure(403, "service_denied"); }
    public static AgentFailure unavailable() { return new AgentFailure(503, "access_unavailable"); }
}
