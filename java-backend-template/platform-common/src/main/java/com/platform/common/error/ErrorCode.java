package com.platform.common.error;

/**
 * 稳定、可机器识别的错误码契约。
 */
public interface ErrorCode
{
    String getErrorCode();

    int getStatusCode();

    String getDefaultMessage();
}
