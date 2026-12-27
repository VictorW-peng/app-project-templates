package com.app.web.contract;

import java.util.List;
import java.util.stream.LongStream;
import java.util.Set;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.context.SecurityContextHolder;
import com.app.common.core.domain.entity.SysRole;
import com.app.common.core.domain.entity.SysUser;
import com.app.common.core.domain.model.LoginUser;
import com.app.common.core.service.AccessAudit;
import com.app.common.exception.ServiceException;
import com.app.system.mapper.*;
import com.app.system.service.impl.AccessManagementImpl;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.*;

class AccessManagementTest
{
    private final SysUserMapper users = mock(SysUserMapper.class);
    private final SysRoleMapper roles = mock(SysRoleMapper.class);
    private final SysUserRoleMapper members = mock(SysUserRoleMapper.class);
    private final SysRoleMenuMapper menus = mock(SysRoleMenuMapper.class);
    private final AccessAudit audit = mock(AccessAudit.class);
    private final XinjingMapper identities = mock(XinjingMapper.class);
    private final com.app.common.config.XinjingSettings xj = mock(com.app.common.config.XinjingSettings.class);
    private final AccessManagementImpl service = new AccessManagementImpl(users, roles, members, menus, audit, false, identities, xj);

    private void actor(long id, String permission)
    {
        var principal = new LoginUser(id, null, new SysUser(), Set.of(permission));
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(principal, null, principal.getAuthorities()));
    }

    @AfterEach
    void clear() { SecurityContextHolder.clearContext(); }

    private SysRole role(long id, String key)
    {
        SysRole role = new SysRole();
        role.setRoleId(id);
        role.setRoleKey(key);
        return role;
    }

    @Test
    void memberManagerCannotDelegateOrEditManagers()
    {
        actor(7L, "system:user:edit");
        var user = new SysUser();
        user.setUserId(8L);
        when(users.lockMember(8)).thenReturn(user);
        when(roles.selected(List.of(2L))).thenReturn(List.of(role(2, "member-manager")));
        assertThatThrownBy(() -> service.setRoles(8, List.of(2L))).isInstanceOf(ServiceException.class);
        when(roles.memberships(List.of(8L))).thenReturn(List.of(new SysRoleMapper.Membership(8L, 3L, "role-manager", "管理")));
        assertThatThrownBy(() -> service.setRoles(8, List.of())).isInstanceOf(ServiceException.class);
        verifyNoInteractions(members);
    }

    @Test
    void reservedAndUnknownPermissionsNeverReachReplacement()
    {
        actor(1, "*:*:*");
        when(roles.lockRole(100)).thenReturn(role(100, "reader"));
        when(roles.lockRole(2)).thenReturn(role(2, "member-manager"));
        for (String code : List.of("system:user:edit", "*:*:*", "business:unknown:query"))
            assertThatThrownBy(() -> service.setPermissions(100, List.of(code))).isInstanceOf(ServiceException.class);
        assertThatThrownBy(() -> service.setPermissions(2, List.of())).isInstanceOf(ServiceException.class);
        verifyNoInteractions(menus);
    }

    @Test
    void assignableCatalogRequiresBothFeatureAndEnabledMenu()
    {
        actor(1, "*:*:*");
        var enabled = new AccessManagementImpl(users, roles, members, menus, audit, true, identities, xj);
        String query = "business:example:query";
        String agent = "business:agent:use";
        when(roles.lockRole(100)).thenReturn(role(100, "reader"));
        when(roles.permissionId(query)).thenReturn(1047L);
        when(roles.permissionId(agent)).thenReturn(null);
        assertThat(enabled.permissions()).extracting(item -> item.code()).containsExactly(query);
        assertThatThrownBy(() -> enabled.setPermissions(100, List.of(query, agent))).isInstanceOf(ServiceException.class);
        when(roles.permissionId(agent)).thenReturn(1048L);
        assertThat(service.permissions()).extracting(item -> item.code()).containsExactly(query);
        assertThat(enabled.permissions()).extracting(item -> item.label()).containsExactly("查看示例业务", "使用助手");
        assertThatThrownBy(() -> service.setPermissions(100, List.of(agent))).isInstanceOf(ServiceException.class);
        for (var denied : List.of(agent, "*:*:*", "system:user:list", "business:other:query"))
            assertThatThrownBy(() -> enabled.setPermissions(100, List.of(agent, denied))).isInstanceOf(ServiceException.class);
        verifyNoInteractions(menus, audit);
        for (var rights : List.of(List.of(query, agent), List.of(agent), List.of(query), List.<String>of()))
            assertThat(enabled.setPermissions(100, rights).role().getPermissions()).containsExactlyInAnyOrderElementsOf(rights);
        verify(menus).batchRoleMenu(argThat(links -> links.size() == 2 && links.get(0).getMenuId() == 1047L
                && links.get(1).getMenuId() == 1048L));
        verify(audit).success(1L, "system:role:edit", 100L, "added=[business:agent:use,business:example:query] removed=[]");
    }

    @Test
    void assigningBothRightsRollsBackAsOneUnitIfAuditFails()
    {
        actor(1, "*:*:*");
        var tx = mock(org.springframework.transaction.PlatformTransactionManager.class);
        var enabled = transactional(tx, new AccessManagementImpl(users, roles, members, menus, audit, true, identities, xj));
        when(roles.lockRole(100)).thenReturn(role(100, "reader"));
        when(roles.permissionId("business:example:query")).thenReturn(1047L);
        when(roles.permissionId("business:agent:use")).thenReturn(1048L);
        doThrow(new IllegalStateException()).when(audit).success(anyLong(), any(), any(), any());
        assertThatThrownBy(() -> enabled.setPermissions(100, List.of("business:example:query", "business:agent:use")))
                .isInstanceOf(IllegalStateException.class);
        verify(menus).batchRoleMenu(argThat(links -> links.size() == 2));
        verify(tx).rollback(any());
        verify(tx, never()).commit(any());
    }

    @Test
    void repeatedStatusAndEmptyRoleSetsAreSafe()
    {
        actor(1, "*:*:*");
        SysUser user = new SysUser();
        user.setUserId(8L);
        user.setStatus("1");
        when(users.lockMember(8)).thenReturn(user);
        service.setStatus(8, false);
        verify(users, never()).changeStatus(anyLong(), anyString());
        service.setRoles(8, List.of());
        verify(roles, never()).selected(any());
        verify(members, never()).batchUserRole(any());
    }

    @Test
    void ordinaryMemberRoleCanBeReplacedByFirstAdminButAdminAndSelfAreProtected()
    {
        actor(1, "*:*:*");
        var user = new SysUser();
        user.setUserId(8L);
        when(users.lockMember(8)).thenReturn(user);
        when(roles.selected(List.of(3L))).thenReturn(List.of(role(3, "role-manager")));
        var updated = service.setRoles(8, List.of(3L));
        assertThat(updated.user().getRoles()).extracting(SysRole::getRoleKey).containsExactly("role-manager");
        verify(audit).success(1L, "system:user:edit", 8L, "added=[3] removed=[]");
        when(roles.selected(List.of(1L))).thenReturn(List.of(role(1, "admin")));
        assertThatThrownBy(() -> service.setRoles(8, List.of(1L))).isInstanceOf(ServiceException.class);
        assertThatThrownBy(() -> service.setStatus(1, false)).isInstanceOf(ServiceException.class);
        actor(8, "system:user:edit");
        assertThatThrownBy(() -> service.setRoles(8, List.of())).isInstanceOf(ServiceException.class);
        assertThatThrownBy(() -> service.setRoles(1, List.of())).isInstanceOf(ServiceException.class);
    }

    @Test
    void duplicateOrMissingAssociationsDoNotInsertMember()
    {
        actor(1, "*:*:*");
        for (var ids : List.of(List.<Long>of(), List.of(4L, 4L), List.of(42L)))
            assertThatThrownBy(() -> service.createMember("reader", "读者", "test-password", ids))
                    .isInstanceOf(ServiceException.class);
        verifyNoInteractions(users, members, audit);
    }

    private SysRoleMapper.Membership membership(long role)
    {
        return new SysRoleMapper.Membership(8L, role, "reader", "读者");
    }

    @Test
    void memberChangesDistinguishMixedReplacementClearAndRepeatedClear()
    {
        actor(1, "*:*:*");
        var user = new SysUser();
        user.setUserId(8L);
        when(users.lockMember(8)).thenReturn(user);
        when(roles.memberships(List.of(8L))).thenReturn(List.of(membership(100), membership(101)))
                .thenReturn(List.of(membership(101), membership(102))).thenReturn(List.of());
        when(roles.selected(List.of(102L, 101L))).thenReturn(List.of(role(101, "reader"), role(102, "other")));
        service.setRoles(8, List.of(102L, 101L));
        service.setRoles(8, List.of());
        service.setRoles(8, List.of());
        var order = inOrder(users, roles, members, audit);
        order.verify(users).lockMember(8);
        order.verify(roles).memberships(List.of(8L));
        order.verify(members).deleteUserRoleByUserId(8L);
        order.verify(audit).success(1L, "system:user:edit", 8L, "added=[102] removed=[100]");
        order.verify(audit).success(1L, "system:user:edit", 8L, "added=[] removed=[101,102]");
        order.verify(audit).success(1L, "system:user:edit", 8L, "added=[] removed=[]");
    }

    @Test
    void permissionChangesUseLockedOriginalAndNeverEchoTheRequest()
    {
        actor(1, "*:*:*");
        String code = "business:example:query";
        when(roles.lockRole(100)).thenReturn(role(100, "reader"));
        when(roles.permissionId(code)).thenReturn(1047L);
        when(roles.assigned(List.of(100L))).thenReturn(List.of(new SysRoleMapper.Assigned(100L, code)))
                .thenReturn(List.of());
        service.setPermissions(100, List.of());
        service.setPermissions(100, List.of());
        service.setPermissions(100, List.of(code));
        var order = inOrder(roles, menus, audit);
        order.verify(roles).lockRole(100);
        order.verify(roles).assigned(List.of(100L));
        order.verify(menus).deleteRoleMenuByRoleId(100L);
        order.verify(audit).success(1L, "system:role:edit", 100L, "added=[] removed=[" + code + "]");
        order.verify(audit).success(1L, "system:role:edit", 100L, "added=[] removed=[]");
        order.verify(audit).success(1L, "system:role:edit", 100L, "added=[" + code + "] removed=[]");
    }

    @Test
    void disjointHundredLongRoleSetsFitWithoutTruncation()
    {
        actor(1, "*:*:*");
        var user = new SysUser();
        user.setUserId(8L);
        when(users.lockMember(8)).thenReturn(user);
        var old = LongStream.rangeClosed(Long.MAX_VALUE - 199, Long.MAX_VALUE - 100).boxed().toList();
        var ids = LongStream.rangeClosed(Long.MAX_VALUE - 99, Long.MAX_VALUE).boxed().toList();
        when(roles.memberships(List.of(8L))).thenReturn(old.stream().map(this::membership).toList());
        when(roles.selected(ids)).thenReturn(ids.stream().map(id -> role(id, "reader")).toList());
        service.setRoles(8, ids);
        var rows = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(audit, atLeastOnce()).success(eq(1L), eq("system:user:edit"), eq(8L), rows.capture());
        var added = new java.util.ArrayList<String>();
        var removed = new java.util.ArrayList<String>();
        for (String row : rows.getAllValues())
        {
            assertThat(row.length()).isLessThanOrEqualTo(2000);
            var match = java.util.regex.Pattern.compile("added=\\[([0-9,]*)] removed=\\[([0-9,]*)]").matcher(row);
            assertThat(match.matches()).isTrue();
            if (!match.group(1).isEmpty()) added.addAll(List.of(match.group(1).split(",")));
            if (!match.group(2).isEmpty()) removed.addAll(List.of(match.group(2).split(",")));
        }
        assertThat(added).containsExactlyElementsOf(ids.stream().map(String::valueOf).toList());
        assertThat(removed).containsExactlyElementsOf(old.stream().map(String::valueOf).toList());

        // 后续分行失败与第一行写入同样需要回滚整次替换。
        doNothing().doThrow(new IllegalStateException()).when(audit).success(anyLong(), any(), any(), any());
        var tx = mock(org.springframework.transaction.PlatformTransactionManager.class);
        var managed = transactional(tx);
        assertThatThrownBy(() -> managed.setRoles(8, ids)).isInstanceOf(IllegalStateException.class);
        verify(tx).rollback(any());
        verify(tx, never()).commit(any());
    }

    @Test
    void failedAuditRollsBackRoleAndGrantTogether()
    {
        actor(1, "*:*:*");
        String code = "business:example:query";
        when(roles.permissionId(code)).thenReturn(1047L);
        when(roles.insertRole(any())).thenAnswer(call -> {
            SysRole created = call.getArgument(0);
            created.setRoleId(100L);
            assertThat(created.getRoleSort()).isPositive();
            return 1;
        });
        doThrow(new IllegalStateException("unavailable")).when(audit).success(1L, "system:role:add", 100L, "added=[" + code + "] removed=[]");
        var tx = mock(org.springframework.transaction.PlatformTransactionManager.class);
        var managed = transactional(tx);
        assertThatThrownBy(() -> managed.createRole("reader", "读者", List.of(code))).isInstanceOf(IllegalStateException.class);
        verify(menus).batchRoleMenu(argThat(links -> links.size() == 1 && links.get(0).getMenuId() == 1047L));
        verify(tx).rollback(any());
        verify(tx, never()).commit(any());
    }

    @Test
    void failedAuditRollsBackBothKindsOfClear()
    {
        actor(1, "*:*:*");
        var user = new SysUser();
        user.setUserId(8L);
        when(users.lockMember(8)).thenReturn(user);
        when(roles.memberships(List.of(8L))).thenReturn(List.of(membership(100)));
        when(roles.lockRole(100)).thenReturn(role(100, "reader"));
        when(roles.assigned(List.of(100L))).thenReturn(List.of(new SysRoleMapper.Assigned(100L, "business:example:query")));
        doThrow(new IllegalStateException()).when(audit).success(anyLong(), any(), any(), any());
        var tx = mock(org.springframework.transaction.PlatformTransactionManager.class);
        var managed = transactional(tx);
        assertThatThrownBy(() -> managed.setRoles(8, List.of())).isInstanceOf(IllegalStateException.class);
        assertThatThrownBy(() -> managed.setPermissions(100, List.of())).isInstanceOf(IllegalStateException.class);
        verify(members).deleteUserRoleByUserId(8L);
        verify(menus).deleteRoleMenuByRoleId(100L);
        verify(tx, times(2)).rollback(any());
        verify(tx, never()).commit(any());
    }

    private com.app.system.service.AccessManagement transactional(org.springframework.transaction.PlatformTransactionManager tx)
    {
        return transactional(tx, service);
    }

    private com.app.system.service.AccessManagement transactional(org.springframework.transaction.PlatformTransactionManager tx,
            AccessManagementImpl target)
    {
        var status = new org.springframework.transaction.support.SimpleTransactionStatus();
        when(tx.getTransaction(any())).thenReturn(status);
        var proxy = new org.springframework.aop.framework.ProxyFactory(target);
        var interceptor = new org.springframework.transaction.interceptor.TransactionInterceptor();
        interceptor.setTransactionManager(tx);
        interceptor.setTransactionAttributeSource(new org.springframework.transaction.annotation.AnnotationTransactionAttributeSource());
        proxy.addAdvice(interceptor);
        return (com.app.system.service.AccessManagement) proxy.getProxy();
    }

    @Test
    void pagesUseOriginalTotalAndBatchAssociations()
    {
        actor(7, "system:user:list");
        var page = new com.github.pagehelper.Page<SysUser>(2, 1);
        page.setTotal(23);
        var member = new SysUser();
        member.setUserId(8L);
        page.add(member);
        when(users.members()).thenReturn(page);
        when(roles.memberships(List.of(8L))).thenReturn(List.of(new SysRoleMapper.Membership(8L, 2L, "member-manager", "成员管理员")));
        var result = service.members(2, 1);
        assertThat(result.total()).isEqualTo(23);
        assertThat(result.rows().get(0).readOnly()).isTrue();
        verify(roles).memberships(List.of(8L));
        service.options(1, 10);
        verify(roles).activeRoles(true, false);
    }

    private XinjingMapper.Identity identity(Long memberId)
    {
        return new XinjingMapper.Identity(17, "actual-1234", java.time.Instant.EPOCH, memberId);
    }

    @Test
    void pendingRowsAreUniqueAndMaskTheSubjectEvenWithTheSameHint()
    {
        when(xj.firstVisit()).thenReturn("pending");
        when(identities.lockSubject("actual-1234")).thenReturn(null, identity(null));
        when(identities.register("actual-1234")).thenReturn(1);
        assertThat(service.visit("actual-1234")).isEqualTo(service.visit("actual-1234"));
        verify(identities).register("actual-1234");
        when(identities.pending()).thenReturn(List.of(identity(null),
                new XinjingMapper.Identity(18, "other-1234", java.time.Instant.EPOCH, null)));
        assertThat(service.pending(1, 10).rows()).extracting(row -> row.hint()).containsExactly("****1234", "****1234");
        actor(7, "system:user:edit");
        when(identities.lockId(17)).thenReturn(identity(null));
        assertThatThrownBy(() -> service.link(17L, "other-1234", null, 9L, null, null))
                .isInstanceOfSatisfying(ServiceException.class, e ->
                        assertThat(e.getErrorCode()).isEqualTo(com.app.common.error.CommonErrorCode.CONFLICT));
        verifyNoInteractions(users, members);
        verify(identities, never()).bind(anyLong(), anyLong());
    }

    @Test
    void linkingRechecksTheLockedIdentityAndNeverOverwritesTheFirstWinner()
    {
        actor(7, "system:user:edit");
        when(identities.lockId(17)).thenReturn(identity(null), identity(9L));
        var user = new SysUser();
        user.setUserId(9L);
        user.setStatus("0");
        user.setNickName("周琳");
        when(users.lockMember(9)).thenReturn(user);
        when(roles.memberships(List.of(9L))).thenReturn(List.of(new SysRoleMapper.Membership(9L, 100L, "reader", "读者")));
        when(identities.bind(17, 9)).thenReturn(1);
        var linked = service.link(17L, "actual-1234", null, 9L, null, null);
        assertThat(linked.user()).isSameAs(user);
        assertThat(user.getRoles()).extracting(SysRole::getRoleId).containsExactly(100L);
        actor(8, "system:user:edit");
        assertThatThrownBy(() -> service.link(17L, "actual-1234", null, 10L, null, null))
                .isInstanceOfSatisfying(ServiceException.class, e ->
                        assertThat(e.getErrorCode()).isEqualTo(com.app.common.error.CommonErrorCode.CONFLICT));
        verify(users, never()).lockMember(10);
        verify(identities).bind(anyLong(), anyLong());
        verify(audit).success(7L, "xinjing:link", 9L, "identity=17");
        verifyNoInteractions(members);
    }

    @Test
    void prelinkedDoesNotRegisterAndExistingAssignmentAlwaysWins()
    {
        when(xj.firstVisit()).thenReturn("prelinked");
        assertThat(service.visit("absent")).isNull();
        when(identities.lockSubject("actual-1234")).thenReturn(identity(9L));
        when(xj.firstVisit()).thenReturn("base_role");
        assertThat(service.visit("actual-1234").memberId()).isEqualTo(9L);
        verify(identities, never()).register(anyString());
        verifyNoInteractions(users, members, roles);
    }

    @Test
    void prelinkRejectsProtectedMembersAndInconsistentChoicesEvenForAdmin()
    {
        actor(1, "*:*:*");
        when(identities.register("subject")).thenReturn(1);
        when(identities.lockSubject("subject")).thenReturn(identity(null));
        var target = new SysUser();
        target.setUserId(9L);
        target.setStatus("0");
        when(users.lockMember(9)).thenReturn(target);
        when(identities.protectedMember(9L)).thenReturn(true);
        assertThatThrownBy(() -> service.link(null, null, "subject", 9L, null, null)).isInstanceOf(ServiceException.class);
        assertThatThrownBy(() -> service.link(null, null, "subject", 1L, null, null)).isInstanceOf(ServiceException.class);
        assertThatThrownBy(() -> service.link(17L, "sub", "subject", 9L, null, null)).isInstanceOf(ServiceException.class);
        assertThatThrownBy(() -> service.link(17L, null, null, 9L, null, null)).isInstanceOf(ServiceException.class);
        assertThatThrownBy(() -> service.link(17L, "sub", null, 9L, "周琳", List.of(3L))).isInstanceOf(ServiceException.class);
        when(roles.selected(List.of(3L))).thenReturn(List.of(role(3, "role-manager")));
        assertThatThrownBy(() -> service.link(null, null, "subject", null, "周琳", List.of(3L))).isInstanceOf(ServiceException.class);
        when(xj.connected()).thenReturn(true);
        assertThatThrownBy(() -> service.createMember("xj-reserved", "周琳", "unused", List.of(3L))).isInstanceOf(ServiceException.class);
        verify(identities, never()).bind(anyLong(), anyLong());
        verifyNoInteractions(audit, members);
    }

    @Test
    void baseRoleRequiresActiveOrdinaryGrantAndNeverGeneratesAPassword()
    {
        when(xj.firstVisit()).thenReturn("base_role");
        when(xj.baseRoleKey()).thenReturn("reader");
        when(identities.lockSubject("actual-1234")).thenReturn(identity(null));
        when(identities.baseRole("reader")).thenReturn(null, 100L);
        assertThatThrownBy(() -> service.visit("actual-1234")).isInstanceOf(ServiceException.class);
        when(roles.selected(List.of(100L))).thenReturn(List.of(role(100, "reader")));
        for (String code : List.of("system:user:list", "*:*:*"))
        {
            when(roles.assigned(List.of(100L))).thenReturn(List.of(new SysRoleMapper.Assigned(100L, code)));
            assertThatThrownBy(() -> service.visit("actual-1234")).isInstanceOf(ServiceException.class);
        }
        verifyNoInteractions(users, members);
        when(roles.assigned(List.of(100L))).thenReturn(List.of());
        when(users.insertUser(any())).thenAnswer(call -> {
            SysUser user = call.getArgument(0);
            assertThat(user.getUserName()).startsWith("xj-").hasSize(30);
            assertThat(user.getPassword()).isEqualTo(com.app.common.config.XinjingSettings.NO_PASSWORD);
            user.setUserId(9L);
            return 1;
        });
        when(identities.bind(17, 9)).thenReturn(1);
        assertThat(service.visit("actual-1234").memberId()).isEqualTo(9L);
        verify(members).batchUserRole(argThat(rows -> rows.size() == 1 && rows.get(0).getRoleId() == 100));
    }

    @Test
    void provisionAndBindingRollBackOnAuditFailure()
    {
        actor(7, "system:user:add");
        when(identities.lockId(17)).thenReturn(identity(null));
        when(roles.selected(List.of(100L))).thenReturn(List.of(role(100, "reader")));
        when(users.insertUser(any())).thenAnswer(call -> {
            ((SysUser) call.getArgument(0)).setUserId(9L);
            return 1;
        });
        when(identities.bind(17, 9)).thenReturn(1);
        doThrow(new IllegalStateException()).when(audit).success(eq(7L), eq("xinjing:create"), eq(9L), any());
        var tx = mock(org.springframework.transaction.PlatformTransactionManager.class);
        assertThatThrownBy(() -> transactional(tx).link(17L, "actual-1234", null, null, "韩梅", List.of(100L)))
                .isInstanceOf(IllegalStateException.class);
        verify(members).batchUserRole(any());
        verify(identities).bind(17, 9);
        verify(tx).rollback(any());
        verify(tx, never()).commit(any());
    }

    @Test
    void simultaneousConfirmationsCannotBothBindTheSameIdentity() throws Exception
    {
        // 即便两个请求都读到待授权快照，条件更新也必须只允许一次成功。
        var bothReady = new java.util.concurrent.CyclicBarrier(2);
        var claimed = new java.util.concurrent.atomic.AtomicBoolean();
        when(identities.lockId(17)).thenReturn(identity(null));
        when(users.lockMember(anyLong())).thenAnswer(call -> {
            var user = new SysUser();
            user.setUserId(call.getArgument(0));
            user.setStatus("0");
            return user;
        });
        when(identities.bind(eq(17L), anyLong())).thenAnswer(call -> {
            bothReady.await(5, java.util.concurrent.TimeUnit.SECONDS);
            return claimed.compareAndSet(false, true) ? 1 : 0;
        });
        var pool = java.util.concurrent.Executors.newFixedThreadPool(2);
        try
        {
            var attempts = List.of(7L, 8L).stream().map(operator -> pool.submit(() -> {
                actor(operator, "system:user:edit");
                try
                {
                    service.link(17L, "actual-1234", null, operator + 10, null, null);
                    return 200;
                }
                catch (ServiceException denied)
                {
                    return denied.getErrorCode().getStatusCode();
                }
                finally { clear(); }
            })).toList();
            assertThat(List.of(attempts.get(0).get(), attempts.get(1).get())).containsExactlyInAnyOrder(200, 409);
            verify(audit).success(anyLong(), eq("xinjing:link"), anyLong(), eq("identity=17"));
        }
        finally { pool.shutdownNow(); }
    }

    @Test
    void sourceHintsDescribeBindingsAndRejectDuplicateIds()
    {
        var ids = List.of(8L, 9L, 10L);
        when(identities.sources(eq(ids), any())).thenReturn(List.of(
                new XinjingMapper.Origin(8, null, false),
                new XinjingMapper.Origin(9, "actual-1234", false),
                new XinjingMapper.Origin(10, "abc", true)));
        var page = service.sources(ids);
        assertThat(page.rows()).extracting(row -> row.source()).containsExactly("local", "both", "xinjing");
        assertThat(page.rows()).extracting(row -> row.hint()).containsExactly(null, "****1234", "****");
        assertThatThrownBy(() -> service.sources(List.of(8L, 8L))).isInstanceOf(ServiceException.class);
    }


    @Test
    void invalidPrelinksAndPartialAlternativesFailBeforeRegistration()
    {
        actor(7, "system:user:edit");
        for (var sub : List.of(" subject", "subject ", "\tsubject", "subject\u3000", "subject\u00a0"))
            assertThatThrownBy(() -> service.link(null, null, sub, 9L, null, null))
                    .isInstanceOfSatisfying(ServiceException.class, error -> assertThat(error.getCode()).isEqualTo(400));
        assertThatThrownBy(() -> service.link(17L, null, "subject", 9L, null, null)).isInstanceOf(ServiceException.class);
        assertThatThrownBy(() -> service.link(null, "subject", "subject", 9L, null, null)).isInstanceOf(ServiceException.class);
        assertThatThrownBy(() -> service.link(null, null, "subject", 9L, "周琳", null)).isInstanceOf(ServiceException.class);
        assertThatThrownBy(() -> service.link(null, null, "subject", 9L, null, List.of(3L))).isInstanceOf(ServiceException.class);
        verifyNoInteractions(identities, users, members, audit);
    }

    @Test
    void newlyRegisteredIdentityRollsBackIfAdmissionRoleIsInvalid()
    {
        when(xj.firstVisit()).thenReturn("base_role");
        when(xj.baseRoleKey()).thenReturn("reader");
        when(identities.register("actual-1234")).thenReturn(1);
        when(identities.lockSubject("actual-1234")).thenReturn(null, identity(null), null, identity(null));
        when(identities.baseRole("reader")).thenReturn(null, 100L);
        when(roles.selected(List.of(100L))).thenReturn(List.of(role(100, "reader")));
        when(roles.assigned(List.of(100L))).thenReturn(List.of(new SysRoleMapper.Assigned(100L, "system:user:list")));
        for (int i = 0; i < 2; i++)
        {
            var tx = mock(org.springframework.transaction.PlatformTransactionManager.class);
            assertThatThrownBy(() -> transactional(tx).visit("actual-1234"))
                    .isInstanceOfSatisfying(ServiceException.class, error -> assertThat(error.getCode()).isEqualTo(403));
            verify(tx).rollback(any());
            verify(tx, never()).commit(any());
        }
        verifyNoInteractions(users, members);
        verify(identities, never()).bind(anyLong(), anyLong());
    }
}
