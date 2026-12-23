package com.platform.web.assembler;

import java.util.Collections;
import java.util.List;
import com.platform.system.domain.SysConfig;
import com.platform.web.domain.request.system.ConfigCreateRequest;
import com.platform.web.domain.request.system.ConfigQueryRequest;
import com.platform.web.domain.request.system.ConfigUpdateRequest;
import com.platform.web.domain.vo.system.ConfigVo;

/** 参数设置 API 模型与持久化模型之间的显式装配边界。 */
public final class ConfigApiAssembler
{
    private ConfigApiAssembler()
    {
    }

    public static SysConfig toDomain(ConfigQueryRequest request)
    {
        SysConfig config = new SysConfig();
        config.setConfigName(request.getConfigName());
        config.setConfigKey(request.getConfigKey());
        config.setConfigType(request.getConfigType());
        config.getParams().put("beginTime", request.getBeginTime());
        config.getParams().put("endTime", request.getEndTime());
        return config;
    }

    public static SysConfig toDomain(ConfigCreateRequest request)
    {
        SysConfig config = new SysConfig();
        config.setConfigName(request.configName());
        config.setConfigKey(request.configKey());
        config.setConfigValue(request.configValue());
        config.setConfigType(normalizeConfigType(request.configType()));
        config.setRemark(request.remark());
        return config;
    }

    public static SysConfig toDomain(ConfigUpdateRequest request)
    {
        SysConfig config = new SysConfig();
        config.setConfigId(request.configId());
        config.setConfigName(request.configName());
        config.setConfigKey(request.configKey());
        config.setConfigValue(request.configValue());
        config.setConfigType(normalizeConfigType(request.configType()));
        config.setRemark(request.remark());
        return config;
    }

    public static ConfigVo toVo(SysConfig config)
    {
        if (config == null)
        {
            return null;
        }
        return new ConfigVo(config.getConfigId(), config.getConfigName(), config.getConfigKey(),
                config.getConfigValue(), config.getConfigType(), config.getCreateBy(), config.getCreateTime(),
                config.getUpdateBy(), config.getUpdateTime(), config.getRemark());
    }

    public static List<ConfigVo> toVos(List<SysConfig> configs)
    {
        return configs == null ? Collections.emptyList() : configs.stream().map(ConfigApiAssembler::toVo).toList();
    }

    private static String normalizeConfigType(String configType)
    {
        return configType == null || configType.isBlank() ? "N" : configType;
    }
}
