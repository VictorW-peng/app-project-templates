package com.app.system.service;

import java.util.List;
import com.app.common.core.domain.entity.SysRole;
import com.app.common.core.domain.entity.SysUser;

public interface AccessManagement
{
    record Page<T>(List<T> rows, long total) {}
    record ManagedMember(SysUser user, boolean readOnly) {}
    record GrantOption(String code, String label) {}
    record ManagedRole(SysRole role, boolean readOnly) {}

    record Visit(long id, Long memberId) {}
    record Pending(long id, String hint, java.time.Instant firstSeenAt) {}
    record Source(long memberId, String source, String hint) {}

    boolean consumeTicket(String jti, java.time.Instant expiresAt);
    Visit visit(String subject);
    Page<Pending> pending(int page, int size);
    Page<Source> sources(List<Long> ids);
    ManagedMember link(Long pendingId, String expectedSub, String sub, Long memberId, String name, List<Long> roleIds);

    Page<ManagedMember> members(int page, int size);
    Page<SysRole> options(int page, int size);
    Page<ManagedRole> roles(int page, int size);
    ManagedMember createMember(String username, String name, String password, List<Long> roleIds);
    ManagedMember setRoles(long id, List<Long> roleIds);
    ManagedMember setStatus(long id, boolean enabled);
    ManagedRole createRole(String key, String name, List<String> permissions);
    ManagedRole setPermissions(long id, List<String> permissions);
    List<GrantOption> permissions();
}
