package com.app.web.contract;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import org.apache.ibatis.builder.xml.XMLMapperBuilder;
import org.apache.ibatis.session.Configuration;
import org.junit.jupiter.api.Test;
import com.app.common.core.service.AccessAudit;
import com.app.system.service.ISysUserService;
import com.app.system.mapper.*;
import com.app.system.service.impl.AccessAuditImpl;
import com.app.system.service.impl.UserDirectoryImpl;
import com.app.common.exception.user.UserPasswordNotMatchException;
import com.app.common.utils.RequestContext;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class AccessPersistenceTest
{
    @Test
    void bindsPostgresStatementsWithoutConnections() throws Exception
    {
        var config = new Configuration();
        config.getTypeAliasRegistry().registerAliases("com.app.common.core.domain.entity");
        config.getTypeAliasRegistry().registerAliases("com.app.system.domain");
        for (Class<?> mapper : List.of(SysUserMapper.class, SysRoleMapper.class, SysUserRoleMapper.class, XinjingMapper.class,
                SysRoleMenuMapper.class, SysLogininforMapper.class))
        {
            String resource = "mapper/system/" + mapper.getSimpleName() + ".xml";
            try (var stream = getClass().getClassLoader().getResourceAsStream(resource))
            {
                new XMLMapperBuilder(stream, config, resource, config.getSqlFragments()).parse();
            }
            for (var method : mapper.getDeclaredMethods())
                assertThat(config.hasStatement(mapper.getName() + "." + method.getName())).as(method.getName()).isTrue();
        }
        var postgres = new com.alibaba.druid.wall.spi.PGWallProvider();
        for (String statement : List.of("XinjingMapper.register", "XinjingMapper.lockSubject", "XinjingMapper.lockId",
                "XinjingMapper.purgeExpiredTickets", "XinjingMapper.consumeTicket",
                "XinjingMapper.pending", "XinjingMapper.sources", "XinjingMapper.bind", "XinjingMapper.baseRole",
                "XinjingMapper.protectedMember", "XinjingMapper.unavailable", "SysUserMapper.entryMember", "SysUserMapper.current", "SysUserMapper.lockMember",
                "SysUserMapper.changeStatus", "SysUserMapper.changePassword", "SysUserMapper.confirmLogin", "SysRoleMapper.selected",
                "SysRoleMapper.lockRole", "SysRoleMapper.permissionId", "SysRoleMapper.memberships", "SysRoleMapper.assigned"))
        {
            var sql = config.getMappedStatement("com.app.system.mapper." + statement)
                    .getBoundSql(Map.of("ids", List.of(2L, 3L))).getSql();
            assertThat(postgres.check(sql).getViolations()).as(statement).isEmpty();
        }
        assertThat(config.getMappedStatement(XinjingMapper.class.getName() + ".register")
                .getBoundSql(Map.of()).getSql()).contains("on conflict (issuer, subject) do nothing");
        assertThat(config.getMappedStatement(XinjingMapper.class.getName() + ".purgeExpiredTickets")
                .getBoundSql(Map.of()).getSql()).contains("expires_at <= current_timestamp", "limit 128");
        assertThat(config.getMappedStatement(XinjingMapper.class.getName() + ".consumeTicket")
                .getBoundSql(Map.of()).getSql()).contains("on conflict (issuer, jti) do nothing");
        for (String name : List.of("lockId", "lockSubject"))
            assertThat(config.getMappedStatement(XinjingMapper.class.getName() + "." + name)
                    .getBoundSql(Map.of()).getSql()).contains("for update");
        assertThat(config.getMappedStatement(XinjingMapper.class.getName() + ".bind")
                .getBoundSql(Map.of()).getSql()).contains("member_id is null");
        var password = config.getMappedStatement(SysUserMapper.class.getName() + ".changePassword").getBoundSql(Map.of());
        assertThat(password.getSql()).contains("where user_id = ?", "password = ?", "session_version = ?",
                "status = '0'", "del_flag = '0'");
        assertThat(password.getParameterMappings()).extracting(org.apache.ibatis.mapping.ParameterMapping::getProperty)
                .containsExactly("password", "id", "version", "expectedHash");
        String current = config.getMappedStatement(SysUserMapper.class.getName() + ".current")
                .getBoundSql(Map.of("id", 1L, "version", 0L)).getSql();
        assertThat(current).contains("u.session_version = ?", "r.status = '0'", "r.del_flag = '0'",
                "m.status = '0'", "u.status = '0'", "u.del_flag = '0'").doesNotContain("password");
        String options = config.getMappedStatement(SysRoleMapper.class.getName() + ".activeRoles")
                .getBoundSql(Map.of("options", true, "admin", false)).getSql();
        assertThat(options).contains("role_id != 1", "member-manager", "role-manager", "order by role_id");
        assertThat(config.getMappedStatement(SysRoleMapper.class.getName() + ".selected")
                .getBoundSql(Map.of("ids", List.of(2L, 3L))).getParameterMappings()).hasSize(2);
        assertThat(config.getMappedStatement(SysUserMapper.class.getName() + ".changeStatus")
                .getBoundSql(Map.of("id", 8L, "status", "1")).getSql())
                .contains("session_version + case when ? = '1' then 1 else 0 end", "status != ?");
    }

    @Test
    void seedsMatchTheOnlyAssignablePermissions() throws Exception
    {
        var sql = Files.readString(Path.of("../docs/database/postgresql-schema-and-seed.template.sql"));
        assertThat(sql).doesNotContainIgnoringCase("captcha");
        assertThat(sql).contains("session_version BIGINT NOT NULL DEFAULT 0", ":'first_admin_password_hash'",
                ":'first_admin_username'", "(2, 100), (2, 1001), (2, 1002), (2, 1046)", "(3, 101), (3, 1008), (3, 1009)",
                "ALTER COLUMN role_id RESTART WITH 100", "ALTER COLUMN menu_id RESTART WITH 2000")
                .doesNotContain("sys.user.initPassword").doesNotContainPattern("[$]2[aby][$][0-9]{2}[$]");
        Map<Integer, String> expected = Map.of(100, "system:user:list", 1001, "system:user:add", 1002, "system:user:edit",
                1046, "system:user:status", 101, "system:role:list", 1008, "system:role:add",
                1009, "system:role:edit", 1047, "business:example:query", 1048, "business:agent:use");
        expected.forEach((id, code) -> assertThat(sql.lines().filter(line -> line.strip().startsWith("(" + id + ",")
                && line.contains("'" + code + "'")).count()).as(code).isEqualTo(1));
    }

    @Test
    void currentAggregatesAUsersEffectiveGrantsInOneRead()
    {
        var users = mock(SysUserMapper.class);
        var directory = new UserDirectoryImpl(mock(ISysUserService.class), users, mock(AccessAudit.class));
        when(users.current(8, 7)).thenReturn(List.of(
                new SysUserMapper.Grant(8L, "reader", "读者", null, 2L, "member-manager", "system:user:list"),
                new SysUserMapper.Grant(8L, "reader", "读者", null, 2L, "member-manager", "system:user:add"),
                new SysUserMapper.Grant(8L, "reader", "读者", null, null, null, null)));
        var current = directory.current(8, 7).orElseThrow();
        assertThat(current.getPermissions()).containsExactly("system:user:list", "system:user:add");
        assertThat(current.getUser().getRoles()).hasSize(1);
        assertThat(current.getUser().getSessionVersion()).isEqualTo(7);
        assertThat(current.getPassword()).isNull();
        verify(users).current(8, 7);
        verifyNoMoreInteractions(users);
    }

    @Test
    void disableBetweenAuthenticationAndIssuanceCannotLogSuccess()
    {
        var users = mock(SysUserMapper.class);
        var events = mock(SysLogininforMapper.class);
        var audit = new AccessAuditImpl(events, users, java.time.Clock.systemUTC(), "orders");
        assertThatThrownBy(() -> audit.signedIn(8, 7, "127.0.0.1", Long.MAX_VALUE)).isInstanceOf(UserPasswordNotMatchException.class);
        verifyNoInteractions(events);
        org.slf4j.MDC.put(RequestContext.REQUEST_ID_MDC_KEY, "request-1");
        try
        {
            audit.rejected(8L, "system:user:edit", 9L, 403);
            verify(events).operationEvent("8", "system:user:edit", 1, "app=orders request=request-1 target=9 status=403", "");
            audit.agent(8L, "agent:tooling/in-use", 403, "run_id=r1 invocation_id=i1");
            verify(events).operationEvent("8", "agent:tooling/in-use", 1,
                    "app=orders request=request-1 target=null status=403", "run_id=r1 invocation_id=i1");
            audit.signedOut(8L);
            verify(events).sessionEvent("8", "0", "logout app=orders request=request-1 status=204");
        }
        finally { RequestContext.clear(); }
    }

    @Test
    void expirationDuringSuccessAuditAbortsTheLoginTransaction()
    {
        var clock = mock(java.time.Clock.class);
        var users = mock(SysUserMapper.class);
        var events = mock(SysLogininforMapper.class);
        when(users.confirmLogin(8, 7, "127.0.0.1")).thenReturn(1);
        when(clock.instant()).thenReturn(java.time.Instant.ofEpochMilli(9000));
        var audit = new AccessAuditImpl(events, users, clock, "orders");
        assertThatThrownBy(() -> audit.signedIn(8, 7, "127.0.0.1", 9000))
                .isInstanceOf(UserPasswordNotMatchException.class);
        var order = inOrder(events, clock);
        order.verify(events).sessionEvent(eq("8"), eq("0"), any());
        order.verify(clock).instant();
    }

    @Test
    void passwordChangeReportsNoContent()
    {
        var events = mock(SysLogininforMapper.class);
        var audit = new AccessAuditImpl(events, mock(SysUserMapper.class), java.time.Clock.systemUTC(), "orders");
        audit.success(8L, "password", 8L, "");
        verify(events).operationEvent(eq("8"), eq("password"), eq(0), endsWith("target=8 status=204"), eq(""));
    }

    @Test
    void passwordAuditReceivesOnlyIdsOnSuccessfulWrite()
    {
        var users = mock(SysUserMapper.class);
        var audit = mock(AccessAudit.class);
        var directory = new UserDirectoryImpl(mock(ISysUserService.class), users, audit);
        when(users.changePassword(8L, 7L, "verified", "encoded")).thenReturn(1, 0);
        assertThat(directory.updatePassword(8L, 7L, "verified", "encoded")).isTrue();
        assertThat(directory.updatePassword(8L, 7L, "verified", "encoded")).isFalse();
        verify(audit).success(8L, "password", 8L, "");
        verifyNoMoreInteractions(audit);
    }

    @Test
    void schemaAndIncrementAgreeOnIdentityUniqueness() throws Exception
    {
        String seed = Files.readString(Path.of("../docs/database/postgresql-schema-and-seed.template.sql"));
        String delta = Files.readString(Path.of("../docs/database/postgresql-xinjing.template.sql"));
        String ddl = delta.substring(delta.indexOf("CREATE TABLE"), delta.indexOf("COMMIT;")).strip();
        assertThat(ddl).contains("UNIQUE (issuer, subject)", "member_id BIGINT UNIQUE REFERENCES sys_user(user_id)",
                "TIMESTAMPTZ", "WHERE member_id IS NULL");
        assertThat(seed).contains(ddl);
    }
}
