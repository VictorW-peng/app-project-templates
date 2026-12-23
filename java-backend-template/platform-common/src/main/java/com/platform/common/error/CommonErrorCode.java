package com.platform.common.error;

import com.platform.common.constant.HttpStatus;

/**
 * 平台公共错误码。业务模块应创建自己的枚举并实现 {@link ErrorCode}。
 */
public enum CommonErrorCode implements ErrorCode
{
    INVALID_ARGUMENT("COMMON.INVALID_ARGUMENT", HttpStatus.BAD_REQUEST, "请求参数不正确"),
    LOGIN_FAILED("AUTH.LOGIN_FAILED", HttpStatus.UNAUTHORIZED, "登录验证失败"),
    UNAUTHORIZED("AUTH.UNAUTHORIZED", HttpStatus.UNAUTHORIZED, "认证失败，请重新登录"),
    FORBIDDEN("AUTH.FORBIDDEN", HttpStatus.FORBIDDEN, "没有权限，请联系管理员授权"),
    NOT_FOUND("COMMON.NOT_FOUND", HttpStatus.NOT_FOUND, "请求资源不存在"),
    METHOD_NOT_ALLOWED("COMMON.METHOD_NOT_ALLOWED", HttpStatus.BAD_METHOD, "请求方式不支持"),
    CONFLICT("COMMON.CONFLICT", HttpStatus.CONFLICT, "数据状态冲突"),
    RATE_LIMITED("COMMON.RATE_LIMITED", 429, "请求过于频繁，请稍后再试"),
    BUSINESS_ERROR("BUSINESS.OPERATION_FAILED", HttpStatus.ERROR, "操作失败"),
    SYSTEM_ERROR("SYSTEM.INTERNAL_ERROR", HttpStatus.ERROR, "系统异常，请联系管理员"),
    WARNING("COMMON.WARNING", HttpStatus.WARN, "系统警告");

    private final String errorCode;
    private final int statusCode;
    private final String defaultMessage;

    CommonErrorCode(String errorCode, int statusCode, String defaultMessage)
    {
        this.errorCode = errorCode;
        this.statusCode = statusCode;
        this.defaultMessage = defaultMessage;
    }

    @Override
    public String getErrorCode()
    {
        return errorCode;
    }

    @Override
    public int getStatusCode()
    {
        return statusCode;
    }

    @Override
    public String getDefaultMessage()
    {
        return defaultMessage;
    }

    public static ErrorCode fromStatusCode(int statusCode)
    {
        for (CommonErrorCode value : values())
        {
            if (value.statusCode == statusCode)
            {
                return value;
            }
        }
        return BUSINESS_ERROR;
    }
}
