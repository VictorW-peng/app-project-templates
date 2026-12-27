package com.app.common.core.service;

/** 仅传服务端动作名、数字目标和已校验的授权标识。 */
public interface AccessAudit
{
    String VERIFIED_PENDING_ID = AccessAudit.class.getName() + ".verifiedPendingId";

    void signedIn(long actor, long version, String ip, long expiresAtMillis);
    void signedOut(Long actor);
    void success(long actor, String action, Long target, String grants);
    void agent(Long actor, String action, int status, String correlation);
    void rejected(Long actor, String action, Long target, int status);
}
