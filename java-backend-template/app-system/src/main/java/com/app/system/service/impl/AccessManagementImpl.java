package com.app.system.service.impl;

import java.time.Instant;
import java.util.*;
import java.util.function.Supplier;
import java.util.stream.Collectors;
import org.springframework.beans.factory.annotation.Value;
import com.app.common.config.XinjingSettings;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import com.github.pagehelper.PageHelper;
import com.github.pagehelper.PageInfo;
import com.app.common.annotation.DataSource;
import com.app.common.core.domain.entity.SysRole;
import com.app.common.core.domain.entity.SysUser;
import com.app.common.core.service.AccessAudit;
import com.app.common.enums.DataSourceType;
import com.app.common.exception.ServiceException;
import com.app.common.utils.SecurityUtils;
import com.app.common.utils.ServletUtils;
import com.app.system.domain.SysRoleMenu;
import com.app.system.domain.SysUserRole;
import com.app.system.mapper.*;
import com.app.system.service.AccessManagement;
import static com.app.common.error.CommonErrorCode.*;

@Service
@DataSource(DataSourceType.MASTER)
public class AccessManagementImpl implements AccessManagement
{
    private static final int AUDIT_BATCH = 45;
    private static final GrantOption EXAMPLE = new GrantOption("business:example:query", "查看示例业务");
    private static final GrantOption AGENT = new GrantOption("business:agent:use", "使用助手");
    private final List<GrantOption> catalog;
    private static final Set<String> BUILT_INS = Set.of("admin", "member-manager", "role-manager");
    private final SysUserMapper users;
    private final SysRoleMapper roles;
    private final SysUserRoleMapper memberships;
    private final SysRoleMenuMapper grants;
    private final AccessAudit audit;
    private final XinjingMapper identities;
    private final XinjingSettings xj;

    public AccessManagementImpl(SysUserMapper users, SysRoleMapper roles, SysUserRoleMapper memberships,
            SysRoleMenuMapper grants, AccessAudit audit,
            @Value("${app.agent-bridge.enabled:false}") boolean bridgeEnabled,
            XinjingMapper identities, XinjingSettings xj)
    {
        this.identities = identities;
        this.xj = xj;
        this.catalog = bridgeEnabled ? List.of(EXAMPLE, AGENT) : List.of(EXAMPLE);
        this.users = users;
        this.roles = roles;
        this.memberships = memberships;
        this.grants = grants;
        this.audit = audit;
    }

    private static <T> Page<T> page(int number, int size, Supplier<List<T>> query)
    {
        if (number < 1 || size < 1 || size > 100) throw new ServiceException(INVALID_ARGUMENT);
        try (var ignored = PageHelper.startPage(number, size).setReasonable(false))
        {
            List<T> rows = query.get();
            return new Page<>(rows, new PageInfo<>(rows).getTotal());
        }
    }

    @Override
    public Page<ManagedMember> members(int number, int size)
    {
        var page = page(number, size, users::members);
        attachRoles(page.rows());
        return new Page<>(page.rows().stream().map(this::member).toList(), page.total());
    }

    @Override
    public Page<SysRole> options(int number, int size)
    {
        return page(number, size, () -> roles.activeRoles(true, SecurityUtils.isAdmin()));
    }

    @Override
    public Page<ManagedRole> roles(int number, int size)
    {
        var page = page(number, size, () -> roles.activeRoles(false, SecurityUtils.isAdmin()));
        Map<Long, Set<String>> permissions = new HashMap<>();
        if (!page.rows().isEmpty())
            for (var grant : roles.assigned(page.rows().stream().map(SysRole::getRoleId).toList()))
                permissions.computeIfAbsent(grant.roleId(), key -> new TreeSet<>()).add(grant.code());
        return new Page<>(page.rows().stream().map(role -> {
            role.setPermissions(role.getRoleId() == 1 ? Set.of("*:*:*")
                    : permissions.getOrDefault(role.getRoleId(), Set.of()));
            return new ManagedRole(role, builtIn(role));
        }).toList(), page.total());
    }

    @Override
    public List<GrantOption> permissions()
    {
        return catalog.stream().filter(item -> roles.permissionId(item.code()) != null).toList();
    }

    private void attachRoles(List<SysUser> rows)
    {
        if (rows.isEmpty()) return;
        Map<Long, List<SysRole>> map = new HashMap<>();
        for (var item : roles.memberships(rows.stream().map(SysUser::getUserId).toList()))
        {
            var role = new SysRole();
            role.setRoleId(item.roleId());
            role.setRoleName(item.name());
            role.setRoleKey(item.key());
            map.computeIfAbsent(item.userId(), key -> new ArrayList<>()).add(role);
        }
        rows.forEach(user -> user.setRoles(map.getOrDefault(user.getUserId(), List.of())));
    }

    private static boolean builtIn(SysRole role)
    {
        return role.getRoleId() == 1 || BUILT_INS.contains(role.getRoleKey());
    }

    private ManagedMember member(SysUser user)
    {
        boolean fixed = user.isAdmin() || user.getUserId().equals(SecurityUtils.getUserId())
                || (!SecurityUtils.isAdmin() && user.getRoles().stream().anyMatch(AccessManagementImpl::builtIn));
        return new ManagedMember(user, fixed);
    }

    private SysUser editable(long id)
    {
        if (id == 1 || id == SecurityUtils.getUserId()) throw new ServiceException(FORBIDDEN);
        var target = users.lockMember(id);
        if (target == null) throw new ServiceException(NOT_FOUND);
        attachRoles(List.of(target));
        if (member(target).readOnly()) throw new ServiceException(FORBIDDEN);
        return target;
    }

    private List<SysRole> assignable(List<Long> ids)
    {
        if (ids.isEmpty()) return List.of();
        if (ids.size() > 100 || ids.size() != new HashSet<>(ids).size()) throw new ServiceException(INVALID_ARGUMENT);
        var selected = roles.selected(ids);
        if (selected.size() != ids.size()) throw new ServiceException(INVALID_ARGUMENT);
        for (var role : selected)
            if (role.getRoleId() == 1 || "admin".equals(role.getRoleKey()) || (builtIn(role) && !SecurityUtils.isAdmin()))
                throw new ServiceException(FORBIDDEN);
        return selected;
    }

    @Override
    @Transactional
    public ManagedMember createMember(String username, String name, String password, List<Long> ids)
    {
        if (ids.isEmpty() || xj.connected() && username.startsWith("xj-")) throw new ServiceException(INVALID_ARGUMENT);
        var selected = assignable(ids);
        var user = new SysUser();
        user.setUserName(username);
        user.setNickName(name);
        user.setStatus("0");
        user.setPassword(SecurityUtils.encryptPassword(password));
        users.insertUser(user);
        user.setPassword(null);
        return saveRoles(user, List.of(), selected, "system:user:add");
    }

    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public boolean consumeTicket(String jti, Instant expiresAt)
    {
        // 首访登记或签发失败也不能恢复已使用的票据。
        identities.purgeExpiredTickets();
        return identities.consumeTicket(jti, expiresAt) == 1;
    }

    @Override
    @Transactional
    public Visit visit(String subject)
    {
        var identity = identities.lockSubject(subject);
        if (identity != null && identity.memberId() != null) return new Visit(identity.id(), identity.memberId());
        if ("prelinked".equals(xj.firstVisit())) return null;
        if (identity == null)
        {
            boolean created = identities.register(subject) == 1;
            identity = identities.lockSubject(subject);
            if (created) audit.success(0, "xinjing:register", identity.id(), "");
        }
        if (identity.memberId() != null || "pending".equals(xj.firstVisit()))
            return new Visit(identity.id(), identity.memberId());
        Long roleId = identities.baseRole(xj.baseRoleKey());
        if (roleId == null) throw new ServiceException(FORBIDDEN);
        var created = provision(identity, hint(subject), List.of(roleId), 0);
        return new Visit(identity.id(), created.getUserId());
    }

    @Override
    public Page<Pending> pending(int number, int size)
    {
        var page = page(number, size, identities::pending);
        return new Page<>(page.rows().stream().map(row ->
                new Pending(row.id(), hint(row.subject()), row.firstSeenAt())).toList(), page.total());
    }

    @Override
    public Page<Source> sources(List<Long> ids)
    {
        if (ids.isEmpty() || ids.size() > 100 || ids.size() != new HashSet<>(ids).size()
                || ids.stream().anyMatch(id -> id == null || id < 1)) throw new ServiceException(INVALID_ARGUMENT);
        var rows = identities.sources(ids, XinjingSettings.NO_PASSWORD).stream().map(row ->
                new Source(row.memberId(), row.subject() == null ? "local" : row.externalOnly() ? "xinjing" : "both",
                        row.subject() == null ? null : hint(row.subject()))).toList();
        return new Page<>(rows, rows.size());
    }

    private static String hint(String subject)
    {
        int count = subject.codePointCount(0, subject.length());
        return count <= 4 ? "****" : "****" + subject.substring(subject.offsetByCodePoints(0, count - 4));
    }

    @Override
    @Transactional
    public ManagedMember link(Long pendingId, String expectedSub, String sub, Long memberId, String name, List<Long> ids)
    {
        if (pendingId == null ? expectedSub != null || !XinjingSettings.validSubject(sub)
                : sub != null || expectedSub == null || expectedSub.isBlank())
            throw new ServiceException(INVALID_ARGUMENT);
        if (memberId == null ? name == null || name.isBlank() || ids == null || ids.isEmpty() : name != null || ids != null)
            throw new ServiceException(INVALID_ARGUMENT);
        long actor = SecurityUtils.getUserId();
        XinjingMapper.Identity identity;
        if (pendingId != null)
        {
            identity = identities.lockId(pendingId);
            if (identity == null) throw new ServiceException(CONFLICT);
            var attributes = ServletUtils.getRequestAttributes();
            if (attributes != null) attributes.getRequest().setAttribute(AccessAudit.VERIFIED_PENDING_ID, identity.id());
            if (!expectedSub.equals(identity.subject())) throw new ServiceException(CONFLICT);
        }
        else
        {
            if (identities.register(sub) != 1) throw new ServiceException(CONFLICT);
            identity = identities.lockSubject(sub);
        }
        if (identity.memberId() != null) throw new ServiceException(CONFLICT);
        if (memberId == null) return member(provision(identity, name.strip(), ids, actor));
        if (memberId == 1 || memberId == actor) throw new ServiceException(FORBIDDEN);
        var target = users.lockMember(memberId);
        if (target == null || !"0".equals(target.getStatus()) || identities.unavailable(memberId, XinjingSettings.NO_PASSWORD))
            throw new ServiceException(CONFLICT);
        if (identities.protectedMember(memberId)) throw new ServiceException(FORBIDDEN);
        attachRoles(List.of(target));
        if (identities.bind(identity.id(), memberId) != 1) throw new ServiceException(CONFLICT);
        audit.success(actor, "xinjing:link", memberId, "identity=" + identity.id());
        return member(target);
    }

    private SysUser provision(XinjingMapper.Identity identity, String name, List<Long> ids, long actor)
    {
        var selected = assignable(ids);
        if (selected.stream().anyMatch(AccessManagementImpl::builtIn)
                || roles.assigned(ids).stream().anyMatch(p -> p.code().startsWith("system:") || p.code().contains("*")))
            throw new ServiceException(FORBIDDEN);
        var user = new SysUser();
        user.setUserName("xj-" + UUID.randomUUID().toString().replace("-", "").substring(0, 27));
        user.setNickName(name);
        user.setPassword(XinjingSettings.NO_PASSWORD);
        user.setStatus("0");
        users.insertUser(user);
        user.setPassword(null);
        attachNewRoles(user, selected);
        if (identities.bind(identity.id(), user.getUserId()) != 1) throw new ServiceException(CONFLICT);
        audit.success(actor, "xinjing:create", user.getUserId(), "identity=" + identity.id());
        auditChanges(actor, "system:user:add", user.getUserId(), List.of(), ids);
        return user;
    }

    @Override
    @Transactional
    public ManagedMember setRoles(long id, List<Long> ids)
    {
        var user = editable(id);
        var selected = assignable(ids);
        var previous = user.getRoles();
        memberships.deleteUserRoleByUserId(id);
        return saveRoles(user, previous, selected, "system:user:edit");
    }

    private ManagedMember saveRoles(SysUser user, List<SysRole> previous, List<SysRole> selected, String action)
    {
        attachNewRoles(user, selected);
        auditChanges(SecurityUtils.getUserId(), action, user.getUserId(), previous.stream().map(SysRole::getRoleId).toList(),
                selected.stream().map(SysRole::getRoleId).toList());
        return member(user);
    }

    private void attachNewRoles(SysUser user, List<SysRole> selected)
    {
        user.setRoles(selected);
        if (!selected.isEmpty())
            memberships.batchUserRole(selected.stream().map(role -> {
                var link = new SysUserRole();
                link.setUserId(user.getUserId());
                link.setRoleId(role.getRoleId());
                return link;
            }).toList());
    }

    @Override
    @Transactional
    public ManagedMember setStatus(long id, boolean enabled)
    {
        var user = editable(id);
        String status = enabled ? "0" : "1";
        if (!status.equals(user.getStatus()))
        {
            if (users.changeStatus(id, status) != 1) throw new ServiceException(CONFLICT);
            user.setStatus(status);
        }
        audit.success(SecurityUtils.getUserId(), "system:user:status", id, enabled ? "enabled" : "disabled");
        return member(user);
    }

    @Override
    @Transactional
    public ManagedRole createRole(String key, String name, List<String> permissions)
    {
        if (BUILT_INS.contains(key)) throw new ServiceException(CONFLICT);
        var menu = validatePermissions(permissions);
        var role = new SysRole();
        role.setRoleKey(key);
        role.setRoleName(name);
        role.setRoleSort(100);
        role.setStatus("0");
        roles.insertRole(role);
        return savePermissions(role, List.of(), menu, "system:role:add");
    }

    @Override
    @Transactional
    public ManagedRole setPermissions(long id, List<String> permissions)
    {
        var role = roles.lockRole(id);
        if (role == null) throw new ServiceException(NOT_FOUND);
        if (builtIn(role)) throw new ServiceException(FORBIDDEN);
        var menu = validatePermissions(permissions);
        var previous = roles.assigned(List.of(id)).stream().map(SysRoleMapper.Assigned::code).toList();
        grants.deleteRoleMenuByRoleId(id);
        return savePermissions(role, previous, menu, "system:role:edit");
    }

    private Map<String, Long> validatePermissions(List<String> permissions)
    {
        for (String code : permissions)
            if (code.startsWith("system:") || code.contains("*")) throw new ServiceException(FORBIDDEN);
        if (permissions.size() > catalog.size() || permissions.size() != new HashSet<>(permissions).size())
            throw new ServiceException(INVALID_ARGUMENT);
        Map<String, Long> selected = new LinkedHashMap<>();
        for (GrantOption item : catalog)
        {
            if (!permissions.contains(item.code())) continue;
            Long id = roles.permissionId(item.code());
            if (id == null) throw new ServiceException(INVALID_ARGUMENT);
            selected.put(item.code(), id);
        }
        if (selected.size() != permissions.size()) throw new ServiceException(INVALID_ARGUMENT);
        return selected;
    }

    private ManagedRole savePermissions(SysRole role, List<String> previous, Map<String, Long> selected, String action)
    {
        if (!selected.isEmpty())
            grants.batchRoleMenu(selected.values().stream().map(id -> {
                var link = new SysRoleMenu();
                link.setRoleId(role.getRoleId());
                link.setMenuId(id);
                return link;
            }).toList());
        role.setPermissions(Set.copyOf(selected.keySet()));
        auditChanges(SecurityUtils.getUserId(), action, role.getRoleId(), previous, role.getPermissions());
        return new ManagedRole(role, false);
    }

    private <T extends Comparable<T>> void auditChanges(long actor, String action, long target, Collection<T> before, Collection<T> after)
    {
        var added = new TreeSet<>(after);
        added.removeAll(before);
        var removed = new TreeSet<>(before);
        removed.removeAll(after);
        // oper_param 最多 2000 字符。每行两侧各至多 45 个 19 位 ID，业务权限仅限显式目录中的两项。
        // 清空后重复提交也保留一条空差异。多行共用请求、目标和写事务。
        int offset = 0;
        do
        {
            audit.success(actor, action, target,
                    "added=" + portion(added, offset) + " removed=" + portion(removed, offset));
            offset += AUDIT_BATCH;
        }
        while (offset < added.size() || offset < removed.size());
    }

    private static String portion(Set<?> values, int offset)
    {
        return values.stream().skip(offset).limit(AUDIT_BATCH).map(String::valueOf)
                .collect(Collectors.joining(",", "[", "]"));
    }
}
