package com.app.common.core.service;

import java.util.StringJoiner;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.MDC;
import com.app.common.core.domain.model.LoginUser;
import com.app.common.utils.RequestContext;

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
        public static final String REQUEST_ID_CANDIDATE = "agentRequestIdCandidate";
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

        public void correlate(HttpServletRequest request, HttpServletResponse response, String reference,
                String run, String invocation)
        {
            String token = request.getHeader("X-Agent-Service-Token");
            if (request.getAttribute(REQUEST_ID_CANDIDATE) instanceof String id
                    && !id.equals(reference) && !id.equals(token))
            {
                MDC.put(RequestContext.REQUEST_ID_MDC_KEY, id);
                response.setHeader(RequestContext.REQUEST_ID_HEADER, id);
            }
            var fields = new StringJoiner(" ");
            if (correlation(run) && !run.equals(reference) && !run.equals(token)) fields.add("run_id=" + run);
            if (correlation(invocation) && !invocation.equals(reference) && !invocation.equals(token))
                fields.add("invocation_id=" + invocation);
            correlation = fields.toString();
        }

        public void record(int status)
        {
            audit.agent(actor, action, status, correlation);
        }
    }
}
