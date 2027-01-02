package com.app.system.mapper;

import java.time.Instant;
import java.util.List;
import org.apache.ibatis.annotations.Param;

public interface XinjingMapper
{
    record Identity(long id, String subject, Instant firstSeenAt, Long memberId)
    {
        @Override public String toString() { return "Identity[" + id + "]"; }
    }
    record Origin(long memberId, String subject, boolean externalOnly)
    {
        @Override public String toString() { return "Origin[" + memberId + "]"; }
    }

    int purgeExpiredTickets();
    int consumeTicket(@Param("jti") String jti, @Param("expiresAt") Instant expiresAt);
    int register(@Param("subject") String subject);
    Identity lockSubject(@Param("subject") String subject);
    Identity lockId(@Param("id") long id);
    int bind(@Param("id") long id, @Param("memberId") long memberId);
    List<Identity> pending();
    List<Origin> sources(@Param("ids") List<Long> ids, @Param("marker") String marker);
    Long baseRole(@Param("key") String key);
    boolean unavailable(@Param("id") long id, @Param("marker") String marker);
    boolean protectedMember(@Param("id") long id);
}
