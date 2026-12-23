package com.platform.web.domain.vo.system;

/** 用户编辑所需的岗位字段。 */
public record PostSummaryVo(Long postId, String postCode, String postName, Integer postSort, String status)
{
}
