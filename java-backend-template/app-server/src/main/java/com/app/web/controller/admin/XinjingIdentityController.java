package com.app.web.controller.admin;

import java.time.Instant;
import java.util.List;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import com.app.common.config.XinjingSettings;
import com.app.common.core.domain.AjaxResult;
import com.app.common.core.page.TableDataInfo;
import com.app.common.error.CommonErrorCode;
import com.app.common.exception.ServiceException;
import com.app.system.service.AccessManagement;
import com.app.web.domain.admin.AccessViews;
import com.fasterxml.jackson.annotation.JsonInclude;
import com.fasterxml.jackson.annotation.JsonProperty;
import com.fasterxml.jackson.annotation.JsonSetter;
import com.fasterxml.jackson.annotation.Nulls;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;

@RestController
@ConditionalOnProperty(name = "app.xinjing.mode", havingValue = "xinjing")
@RequestMapping(value = "/admin/xinjing/identities", produces = "application/json")
public class XinjingIdentityController
{
    private final AccessManagement service;

    public XinjingIdentityController(AccessManagement service) { this.service = service; }

    public record PendingIdentity(long id, @JsonProperty("subject_hint") String hint,
            @JsonProperty("first_seen_at") Instant firstSeenAt) {}
    @JsonInclude(JsonInclude.Include.NON_NULL)
    public record MemberSource(@JsonProperty("member_id") long memberId,
            @Schema(allowableValues = {"local", "xinjing", "both"}) String source,
            @JsonProperty("subject_hint") String hint) {}
    public record PendingPage(int code, String msg, List<PendingIdentity> rows, long total) {}
    public record SourcePage(int code, String msg, List<MemberSource> rows, long total) {}

    // 缺省字段用于选择分支。显式 null 不能代替缺省，避免另一分支混填。
    public static final class LinkIdentity
    {
        @JsonSetter(nulls = Nulls.FAIL) @JsonProperty("pending_id") @Positive public Long pendingId;
        @JsonSetter(nulls = Nulls.FAIL) @JsonProperty("expected_sub") public String expectedSub;
        @JsonSetter(nulls = Nulls.FAIL) @Schema(pattern = XinjingSettings.PRELINK_SUBJECT) public String sub;
        @JsonSetter(nulls = Nulls.FAIL) @JsonProperty("member_id") @Positive public Long memberId;
        @JsonSetter(nulls = Nulls.FAIL) @JsonProperty("display_name") @Size(max = 30) public String displayName;
        @JsonSetter(nulls = Nulls.FAIL) @JsonProperty("role_ids") @Size(min = 1, max = 100)
        public List<@NotNull @Positive Long> roleIds;

        @Override public String toString() { return "LinkIdentity"; }
    }

    @GetMapping
    @PreAuthorize("@ss.hasPermi('system:user:list')")
    @ApiResponse(responseCode = "200", description = "默认待授权分页，传 member_ids 时返回成员来源",
            content = @Content(schema = @Schema(anyOf = {PendingPage.class, SourcePage.class})))
    public TableDataInfo xinjingIdentities(@RequestParam(defaultValue = "1") @Positive int pageNum,
            @RequestParam(defaultValue = "10") @Positive @Max(100) int pageSize,
            @RequestParam(name = "member_ids", required = false) @Size(min = 1, max = 100)
            List<@NotNull @Positive Long> ids, HttpServletRequest request)
    {
        if (request.getParameterMap().containsKey("member_ids"))
        {
            if (ids == null || ids.size() != request.getParameterValues("member_ids").length)
                throw new ServiceException(CommonErrorCode.INVALID_ARGUMENT);
            return AccessViews.page(service.sources(ids), row -> new MemberSource(row.memberId(), row.source(), row.hint()));
        }
        return AccessViews.page(service.pending(pageNum, pageSize),
                row -> new PendingIdentity(row.id(), row.hint(), row.firstSeenAt()));
    }

    @PostMapping(consumes = "application/json")
    @PreAuthorize("#body.memberId == null ? @ss.hasPermi('system:user:add') : @ss.hasPermi('system:user:edit')")
    @ApiResponse(responseCode = "200", description = "核对待授权主体或预关联主体，开通或关联普通成员",
            content = @Content(schema = @Schema(implementation = AccessViews.MemberResponse.class)))
    public AjaxResult linkXinjingIdentity(@Valid @RequestBody LinkIdentity body)
    {
        var member = service.link(body.pendingId, body.expectedSub, body.sub, body.memberId,
                body.displayName, body.roleIds);
        return AjaxResult.success(AccessViews.member(member));
    }
}
