package com.platform.common.enums;

/**
 * 数据源
 * 
 * @author platform
 */
public enum DataSourceType
{
    /**
     * 主库
     */
    MASTER,

    /**
     * 从库
     */
    SLAVE,

    /**
     * Oracle 扩展库（不承载平台系统表）
     */
    ORACLE
}
