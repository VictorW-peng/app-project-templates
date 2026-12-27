package com.app.web.domain.admin;

import java.util.List;
import java.util.function.Function;
import com.app.common.core.domain.entity.SysRole;
import com.app.common.core.page.TableDataInfo;
import com.app.system.service.AccessManagement.*;
import com.fasterxml.jackson.annotation.JsonProperty;

public final class AccessViews
{
    private AccessViews() {}

    public record RoleOption(long id, String key, String name) {}
    public record Member(long id, String username, @JsonProperty("display_name") String displayName,
            boolean enabled, List<RoleOption> roles, @JsonProperty("read_only") boolean readOnly) {}
    public record Role(long id, String key, String name, List<String> permissions,
            @JsonProperty("read_only") boolean readOnly) {}
    public record Permission(String code, String label) {}

    public static Permission permission(GrantOption option)
    {
        return new Permission(option.code(), option.label());
    }

    // 仅描述 TableDataInfo 与 AjaxResult 的具体响应类型。
    public record MemberPage(int code, String msg, List<Member> rows, long total) {}
    public record RolePage(int code, String msg, List<Role> rows, long total) {}
    public record RoleOptionPage(int code, String msg, List<RoleOption> rows, long total) {}
    public record MemberResponse(int code, String msg, Member data) {}
    public record RoleResponse(int code, String msg, Role data) {}
    public record PermissionResponse(int code, String msg, List<Permission> data) {}

    public static RoleOption option(SysRole role)
    {
        return new RoleOption(role.getRoleId(), role.getRoleKey(), role.getRoleName());
    }

    public static Member member(ManagedMember managed)
    {
        var user = managed.user();
        return new Member(user.getUserId(), user.getUserName(), user.getNickName(), "0".equals(user.getStatus()),
                user.getRoles().stream().map(AccessViews::option).toList(), managed.readOnly());
    }

    public static Role role(ManagedRole managed)
    {
        var role = managed.role();
        return new Role(role.getRoleId(), role.getRoleKey(), role.getRoleName(),
                role.getPermissions().stream().sorted().toList(), managed.readOnly());
    }

    public static <T> TableDataInfo page(Page<T> page, Function<T, ?> map)
    {
        TableDataInfo result = new TableDataInfo(page.rows().stream().map(map).toList(), page.total());
        result.setCode(200);
        result.setMsg("查询成功");
        return result;
    }
}
