package com.platform.common.core.domain.model;

/**
 * 登录审计记录。core 侧只描述登录事实；落库映射由用户目录实现方完成。
 */
public record LoginAuditRecord(String username, boolean success, String message, String ip, String browser, String os)
{
}
