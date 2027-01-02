package com.app.web.controller.auth;

import java.util.Collections;
import java.util.List;
import java.util.Set;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.web.bind.annotation.*;
import com.app.common.core.domain.model.LoginUser;
import com.app.common.core.service.AccessAudit;
import com.app.common.core.service.UserDirectory;
import com.app.common.error.CommonErrorCode;
import com.app.common.exception.ServiceException;
import com.app.core.config.properties.SessionProperties;
import com.app.core.security.filter.Credential;
import com.app.core.web.service.TokenService;
import com.app.core.web.service.XinjingTicketVerifier;
import com.app.system.service.AccessManagement;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.enums.ParameterIn;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.headers.Header;

@RestController
@ConditionalOnProperty(name = "app.xinjing.mode", havingValue = "xinjing")
public class XinjingEntryController
{
    private static final org.slf4j.Logger logger = org.slf4j.LoggerFactory.getLogger(XinjingEntryController.class);
    private final XinjingTicketVerifier verifier;
    private final AccessManagement access;
    private final UserDirectory directory;
    private final SessionProperties sessions;
    private final TokenService tokens;
    private final AccessAudit audit;

    public XinjingEntryController(XinjingTicketVerifier verifier, AccessManagement access, UserDirectory directory,
            SessionProperties sessions, TokenService tokens, AccessAudit audit)
    {
        this.verifier = verifier;
        this.access = access;
        this.directory = directory;
        this.sessions = sessions;
        this.tokens = tokens;
        this.audit = audit;
    }

    @GetMapping("/xinjing/entry")
    @Operation(parameters = @Parameter(name = "xj_token", in = ParameterIn.QUERY, required = true,
            schema = @Schema(type = "string", maxLength = 8192, minLength = 1)))
    @ApiResponse(responseCode = "303", description = "导航到本站业务或隔离结果页",
            headers = {@Header(name = "Location"), @Header(name = "Set-Cookie", description = "仅成功签发")})
    public void xinjingEntry(HttpServletRequest request, HttpServletResponse response)
    {
        String base = sessions.cookiePath().substring(0, sessions.cookiePath().length() - 3);
        String outcome = "error";
        Long target = null;
        try
        {
            var prior = navigation(request) ? Credential.select(request, sessions, false) : null;
            var ticket = prior == null ? null : verifier.verify(request.getParameterValues("xj_token"));
            if (ticket != null && access.consumeTicket(ticket.jti(), ticket.expiresAt()))
            {
                var visit = visit(ticket.subject());
                if (visit == null) outcome = "denied";
                else if (visit.memberId() == null)
                {
                    target = visit.id();
                    outcome = "pending";
                }
                else
                {
                    target = visit.memberId();
                    var member = directory.findEntryMember(target).orElse(null);
                    if (member == null || !"0".equals(member.getDelFlag())) outcome = "denied";
                    else if (!"0".equals(member.getStatus())) outcome = "disabled";
                    else
                    {
                        var user = new LoginUser(target, member.getDeptId(), member, Set.of());
                        var issued = tokens.issue(user, new Credential(true, prior.token()));
                        long remaining = tokens.confirm(issued, true, com.app.common.utils.ip.IpUtils.getIpAddr());
                        response.setHeader("Set-Cookie", sessions.cookie(issued.token(), remaining));
                        outcome = "entered";
                    }
                }
            }
        }
        catch (Exception ignored) { /* 无效票据及存储异常均不向页面或日志输出原文。 */ }
        boolean entered = "entered".equals(outcome);
        if (!entered)
        {
            try { audit.rejected(null, "xinjing:" + outcome, target, 403); }
            catch (RuntimeException unavailable) { logger.error("Xinjing entry audit unavailable"); }
        }
        response.setStatus(303);
        response.setHeader("Cache-Control", "no-store");
        response.setHeader("Referrer-Policy", "no-referrer");
        response.setHeader("Location", base + (entered ? "app#xj-entered" : "login#xj-" + outcome));
    }

    private AccessManagement.Visit visit(String subject)
    {
        try { return access.visit(subject); }
        catch (ServiceException failure)
        {
            // 在事务代理完成回滚后，才把基础角色准入失败归为拒绝。
            if (failure.getErrorCode() == CommonErrorCode.FORBIDDEN) return null;
            throw failure;
        }
    }

    private static boolean navigation(HttpServletRequest request)
    {
        if (request.getHeader("Authorization") != null) return false;
        var modes = Collections.list(request.getHeaders("Sec-Fetch-Mode"));
        var destinations = Collections.list(request.getHeaders("Sec-Fetch-Dest"));
        if (!modes.isEmpty() && !modes.equals(List.of("navigate"))) return false;
        if (!destinations.isEmpty() && !destinations.equals(List.of("document"))) return false;
        for (String header : Set.of("Purpose", "Sec-Purpose", "X-Moz"))
            for (String value : Collections.list(request.getHeaders(header)))
            {
                String purpose = value.toLowerCase(java.util.Locale.ROOT);
                if (purpose.contains("prefetch") || purpose.contains("prerender")) return false;
            }
        return true;
    }
}
