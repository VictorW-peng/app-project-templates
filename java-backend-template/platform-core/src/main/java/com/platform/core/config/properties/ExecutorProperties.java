package com.platform.core.config.properties;

import jakarta.validation.constraints.AssertTrue;
import jakarta.validation.constraints.Min;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.stereotype.Component;
import org.springframework.validation.annotation.Validated;

/**
 * 平台异步和调度线程池配置。
 */
@Validated
@Component
@ConfigurationProperties(prefix = "platform.executor")
public class ExecutorProperties
{
    @Min(1)
    private int corePoolSize = 8;

    @Min(1)
    private int maxPoolSize = 32;

    @Min(0)
    private int queueCapacity = 500;

    @Min(0)
    private int keepAliveSeconds = 60;

    @Min(1)
    private int scheduledPoolSize = 2;

    @Min(1)
    private int shutdownAwaitSeconds = 30;

    @AssertTrue(message = "platform.executor.max-pool-size 不能小于 core-pool-size")
    public boolean isPoolSizeValid()
    {
        return maxPoolSize >= corePoolSize;
    }

    public int getCorePoolSize()
    {
        return corePoolSize;
    }

    public void setCorePoolSize(int corePoolSize)
    {
        this.corePoolSize = corePoolSize;
    }

    public int getMaxPoolSize()
    {
        return maxPoolSize;
    }

    public void setMaxPoolSize(int maxPoolSize)
    {
        this.maxPoolSize = maxPoolSize;
    }

    public int getQueueCapacity()
    {
        return queueCapacity;
    }

    public void setQueueCapacity(int queueCapacity)
    {
        this.queueCapacity = queueCapacity;
    }

    public int getKeepAliveSeconds()
    {
        return keepAliveSeconds;
    }

    public void setKeepAliveSeconds(int keepAliveSeconds)
    {
        this.keepAliveSeconds = keepAliveSeconds;
    }

    public int getScheduledPoolSize()
    {
        return scheduledPoolSize;
    }

    public void setScheduledPoolSize(int scheduledPoolSize)
    {
        this.scheduledPoolSize = scheduledPoolSize;
    }

    public int getShutdownAwaitSeconds()
    {
        return shutdownAwaitSeconds;
    }

    public void setShutdownAwaitSeconds(int shutdownAwaitSeconds)
    {
        this.shutdownAwaitSeconds = shutdownAwaitSeconds;
    }
}
