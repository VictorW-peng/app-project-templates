package com.platform.common.error;

import com.platform.common.constant.HttpStatus;

/**
 * 外部或内部集成类错误码。
 */
public enum IntegrationErrorCode implements ErrorCode
{
    PYTHON_SERVICE_DISABLED("INTEGRATION.PYTHON_SERVICE.DISABLED", HttpStatus.ERROR, "Python 服务未启用"),
    PYTHON_SERVICE_UNAUTHORIZED("INTEGRATION.PYTHON_SERVICE.UNAUTHORIZED", HttpStatus.ERROR, "Python 服务认证失败"),
    PYTHON_SERVICE_TIMEOUT("INTEGRATION.PYTHON_SERVICE.TIMEOUT", HttpStatus.ERROR, "Python 服务调用超时"),
    PYTHON_SERVICE_UNAVAILABLE("INTEGRATION.PYTHON_SERVICE.UNAVAILABLE", HttpStatus.ERROR, "Python 服务不可用"),
    PYTHON_SERVICE_BAD_RESPONSE("INTEGRATION.PYTHON_SERVICE.BAD_RESPONSE", HttpStatus.ERROR, "Python 服务响应异常"),
    PYTHON_SERVICE_ERROR("INTEGRATION.PYTHON_SERVICE.ERROR", HttpStatus.ERROR, "Python 服务调用失败");

    private final String errorCode;
    private final int statusCode;
    private final String defaultMessage;

    IntegrationErrorCode(String errorCode, int statusCode, String defaultMessage)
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
}
