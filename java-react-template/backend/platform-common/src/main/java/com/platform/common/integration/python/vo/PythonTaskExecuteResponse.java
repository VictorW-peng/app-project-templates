package com.platform.common.integration.python.vo;

import java.util.HashMap;
import java.util.Map;

/**
 * Python 内部任务执行响应。
 */
public class PythonTaskExecuteResponse
{
    private boolean success;

    private String taskType;

    private Map<String, Object> result = new HashMap<>();

    private String requestId;

    public boolean isSuccess()
    {
        return success;
    }

    public void setSuccess(boolean success)
    {
        this.success = success;
    }

    public String getTaskType()
    {
        return taskType;
    }

    public void setTaskType(String taskType)
    {
        this.taskType = taskType;
    }

    public Map<String, Object> getResult()
    {
        return result;
    }

    public void setResult(Map<String, Object> result)
    {
        this.result = result == null ? new HashMap<>() : result;
    }

    public String getRequestId()
    {
        return requestId;
    }

    public void setRequestId(String requestId)
    {
        this.requestId = requestId;
    }
}
