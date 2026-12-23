package com.platform.common.integration.python;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Min;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;
import org.springframework.validation.annotation.Validated;
import com.platform.common.utils.StringUtils;

/**
 * Java 后端调用 Python 能力服务的配置。
 */
@Validated
@Component
@ConfigurationProperties(prefix = "platform.python-service")
public class PythonServiceProperties
{
    private boolean enabled = false;

    private String baseUrl = "http://127.0.0.1:18081";

    private String internalToken = "";

    @Min(100)
    private int connectTimeoutMillis = 3000;

    @Min(100)
    private int readTimeoutMillis = 30000;

    @AssertTrue(message = "platform.python-service.base-url 不能为空")
    public boolean isBaseUrlValid()
    {
        return !enabled || StringUtils.isNotBlank(baseUrl);
    }

    @AssertTrue(message = "platform.python-service.internal-token 在启用 Python 服务时不能为空")
    public boolean isInternalTokenValid()
    {
        return !enabled || StringUtils.isNotBlank(internalToken);
    }

    public boolean isEnabled()
    {
        return enabled;
    }

    public void setEnabled(boolean enabled)
    {
        this.enabled = enabled;
    }

    public String getBaseUrl()
    {
        return baseUrl;
    }

    public void setBaseUrl(String baseUrl)
    {
        this.baseUrl = baseUrl;
    }

    public String getInternalToken()
    {
        return internalToken;
    }

    public void setInternalToken(String internalToken)
    {
        this.internalToken = internalToken;
    }

    public int getConnectTimeoutMillis()
    {
        return connectTimeoutMillis;
    }

    public void setConnectTimeoutMillis(int connectTimeoutMillis)
    {
        this.connectTimeoutMillis = connectTimeoutMillis;
    }

    public int getReadTimeoutMillis()
    {
        return readTimeoutMillis;
    }

    public void setReadTimeoutMillis(int readTimeoutMillis)
    {
        this.readTimeoutMillis = readTimeoutMillis;
    }
}
