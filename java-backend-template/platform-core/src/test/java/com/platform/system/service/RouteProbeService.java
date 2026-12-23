package com.platform.system.service;

import com.platform.core.datasource.DynamicDataSourceContextHolder;

/** 仅用于验证平台 Service 包的主库路由保护，不访问实际数据库。 */
public class RouteProbeService
{
    public String readRoute()
    {
        return DynamicDataSourceContextHolder.getDataSourceType();
    }
}
