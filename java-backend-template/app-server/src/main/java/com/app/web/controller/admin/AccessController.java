package com.app.web.controller.admin;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Positive;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import com.app.common.core.domain.AjaxResult;
import com.app.common.core.page.TableDataInfo;
import com.app.system.service.AccessManagement;
import com.app.web.domain.admin.AccessRequests.*;
import com.app.web.domain.admin.AccessViews;
import com.app.web.domain.admin.AccessViews.*;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;

@RestController
@RequestMapping(value = "/admin", produces = "application/json")
public class AccessController
{
    private final AccessManagement service;

    public AccessController(AccessManagement service)
    {
        this.service = service;
    }

    @GetMapping("/members")
    @PreAuthorize("@ss.hasPermi('system:user:list')")
    @ApiResponse(responseCode = "200", description = "system:user:list",
            content = @Content(schema = @Schema(implementation = MemberPage.class)))
    public TableDataInfo members(@RequestParam(defaultValue = "1") @Positive int pageNum,
            @RequestParam(defaultValue = "10") @Positive @Max(100) int pageSize)
    {
        return AccessViews.page(service.members(pageNum, pageSize), AccessViews::member);
    }

    @GetMapping("/members/role-options")
    @PreAuthorize("@ss.hasPermi('system:user:list')")
    @ApiResponse(responseCode = "200", description = "system:user:list",
            content = @Content(schema = @Schema(implementation = RoleOptionPage.class)))
    public TableDataInfo roleOptions(@RequestParam(defaultValue = "1") @Positive int pageNum,
            @RequestParam(defaultValue = "10") @Positive @Max(100) int pageSize)
    {
        return AccessViews.page(service.options(pageNum, pageSize), AccessViews::option);
    }

    @PostMapping("/members")
    @PreAuthorize("@ss.hasPermi('system:user:add')")
    @ApiResponse(responseCode = "200", description = "system:user:add",
            content = @Content(schema = @Schema(implementation = MemberResponse.class)))
    public AjaxResult createMember(@Valid @RequestBody CreateMember body)
    {
        var created = service.createMember(body.username(), body.displayName(), body.password(), body.roleIds());
        return AjaxResult.success(AccessViews.member(created));
    }

    @PutMapping("/members/{id}/roles")
    @PreAuthorize("@ss.hasPermi('system:user:edit')")
    @ApiResponse(responseCode = "200", description = "system:user:edit",
            content = @Content(schema = @Schema(implementation = MemberResponse.class)))
    public AjaxResult setRoles(@PathVariable @Positive long id, @Valid @RequestBody SetRoles body)
    {
        return AjaxResult.success(AccessViews.member(service.setRoles(id, body.roleIds())));
    }

    @PutMapping("/members/{id}/status")
    @PreAuthorize("@ss.hasPermi('system:user:status')")
    @ApiResponse(responseCode = "200", description = "system:user:status",
            content = @Content(schema = @Schema(implementation = MemberResponse.class)))
    public AjaxResult setStatus(@PathVariable @Positive long id, @Valid @RequestBody SetStatus body)
    {
        return AjaxResult.success(AccessViews.member(service.setStatus(id, body.enabled())));
    }

    @GetMapping("/roles")
    @PreAuthorize("@ss.hasPermi('system:role:list')")
    @ApiResponse(responseCode = "200", description = "system:role:list",
            content = @Content(schema = @Schema(implementation = RolePage.class)))
    public TableDataInfo roles(@RequestParam(defaultValue = "1") @Positive int pageNum,
            @RequestParam(defaultValue = "10") @Positive @Max(100) int pageSize)
    {
        return AccessViews.page(service.roles(pageNum, pageSize), AccessViews::role);
    }

    @GetMapping("/permissions")
    @PreAuthorize("@ss.hasPermi('system:role:list')")
    @ApiResponse(responseCode = "200", description = "system:role:list",
            content = @Content(schema = @Schema(implementation = PermissionResponse.class)))
    public AjaxResult permissions()
    {
        return AjaxResult.success(service.permissions().stream()
                .map(AccessViews::permission).toList());
    }

    @PostMapping("/roles")
    @PreAuthorize("@ss.hasPermi('system:role:add')")
    @ApiResponse(responseCode = "200", description = "system:role:add",
            content = @Content(schema = @Schema(implementation = RoleResponse.class)))
    public AjaxResult createRole(@Valid @RequestBody CreateRole body)
    {
        return AjaxResult.success(AccessViews.role(service.createRole(body.key(), body.name(), body.permissions())));
    }

    @PutMapping("/roles/{id}/permissions")
    @PreAuthorize("@ss.hasPermi('system:role:edit')")
    @ApiResponse(responseCode = "200", description = "system:role:edit",
            content = @Content(schema = @Schema(implementation = RoleResponse.class)))
    public AjaxResult setPermissions(@PathVariable @Positive long id, @Valid @RequestBody SetPermissions body)
    {
        return AjaxResult.success(AccessViews.role(service.setPermissions(id, body.permissions())));
    }
}
