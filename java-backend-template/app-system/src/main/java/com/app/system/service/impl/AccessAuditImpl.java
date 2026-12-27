package com.app.system.service.impl;

import java.time.Clock;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import com.app.common.annotation.DataSource;
import com.app.common.enums.DataSourceType;
import com.app.common.core.service.AccessAudit;
import com.app.common.exception.user.UserPasswordNotMatchException;
import com.app.common.utils.RequestContext;
import com.app.system.mapper.SysLogininforMapper;
import com.app.system.mapper.SysUserMapper;

@Service
@DataSource(DataSourceType.MASTER)
public class AccessAuditImpl implements AccessAudit
{
    private final SysLogininforMapper events;
    private final SysUserMapper users;
    private final Clock clock;
    private final String application;

    public AccessAuditImpl(SysLogininforMapper events, SysUserMapper users, Clock clock,
            @Value("${spring.application.name}") String application)
    {
        this.events = events;
        this.users = users;
        this.clock = clock;
        this.application = application;
    }

    @Override
    @Transactional
    public void signedIn(long actor, long version, String ip, long expiresAtMillis)
    {
        // 停用若已提交，旧验密版本不能落成功审计或取得凭据。
        if (users.confirmLogin(actor, version, ip) != 1) throw new UserPasswordNotMatchException();
        login(actor, "login", 200);
        // 等锁或写审计期间到期时，回滚本次成功记录。
        if (clock.instant().toEpochMilli() >= expiresAtMillis) throw new UserPasswordNotMatchException();
    }

    @Override
    public void signedOut(Long actor)
    {
        login(actor, "logout", 204);
    }

    @Override
    public void success(long actor, String action, Long target, String grants)
    {
        operation(actor, action, target, grants, "password".equals(action) ? 204 : 200);
    }

    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void rejected(Long actor, String action, Long target, int status)
    {
        if ("login".equals(action) || "logout".equals(action)) login(actor, action, status);
        else operation(actor, action, target, "", status);
    }

    @Override
    public void agent(Long actor, String action, int status, String correlation)
    {
        operation(actor, action, null, correlation, status);
    }

    private void login(Long actor, String action, int status)
    {
        events.sessionEvent(actor == null ? "-" : actor.toString(), status < 400 ? "0" : "1",
                action + " app=" + application + " request=" + RequestContext.getRequestId() + " status=" + status);
    }

    private void operation(Long actor, String action, Long target, String grants, int status)
    {
        events.operationEvent(actor == null ? "-" : actor.toString(), action, status < 400 ? 0 : 1,
                "app=" + application + " request=" + RequestContext.getRequestId() + " target=" + target
                        + " status=" + status, grants);
    }
}
