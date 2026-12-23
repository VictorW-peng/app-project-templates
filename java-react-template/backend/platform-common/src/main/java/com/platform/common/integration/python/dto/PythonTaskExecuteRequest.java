package com.platform.common.integration.python.dto;

import java.util.HashMap;
import java.util.Map;

/**
 * Python 内部任务执行请求。
 */
public class PythonTaskExecuteRequest
{
    private String taskType;

    private Map<String, Object> payload = new HashMap<>();

    public PythonTaskExecuteRequest()
    {
    }

    public PythonTaskExecuteRequest(String taskType, Map<String, Object> payload)
    {
        this.taskType = taskType;
        this.payload = payload == null ? new HashMap<>() : payload;
    }

    public String getTaskType()
    {
        return taskType;
    }

    public void setTaskType(String taskType)
    {
        this.taskType = taskType;
    }

    public Map<String, Object> getPayload()
    {
        return payload;
    }

    public void setPayload(Map<String, Object> payload)
    {
        this.payload = payload == null ? new HashMap<>() : payload;
    }
}
