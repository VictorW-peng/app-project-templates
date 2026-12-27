package com.app.common.core.service;

import com.app.common.core.domain.model.LoginUser;

/** 仅供内部业务操作按已绑定应用和原登录重查当前成员。 */
public interface AgentAccess
{
    LoginUser current(String application, String member, String reference);

    static boolean correlation(String id)
    {
        return id != null && id.matches("[A-Za-z0-9._:-]{1,128}");
    }

    /** 每个服务请求独立创建。仅保留允许进入审计的字段。 */
    final class Call
    {
        public static final String ATTRIBUTE = "agentCall";
        private final AccessAudit audit;
        private final String action;
        private Long actor;
        private String correlation = "";

        public Call(AccessAudit audit, String action)
        {
            this.audit = audit;
            this.action = action;
        }

        public void identify(LoginUser user)
        {
            actor = user.getUserId();
        }

        public void correlate(String run, String invocation, String reference)
        {
            if (correlation(run) && !run.equals(reference)) correlation = "run_id=" + run;
            if (correlation(invocation) && !invocation.equals(reference)) correlation += " invocation_id=" + invocation;
        }

        public void record(int status)
        {
            audit.agent(actor, action, status, correlation);
        }
    }
}
