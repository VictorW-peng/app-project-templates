package com.app.common.enums;

/**
 * 数据源
 * 
 * @author app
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
     * Oracle 扩展库（不承载基座系统表）
     */
    ORACLE
}
