package com.platform.web.assembler;

import static org.assertj.core.api.Assertions.assertThat;
import org.junit.jupiter.api.Test;
import com.platform.system.domain.SysConfig;
import com.platform.web.domain.request.system.ConfigCreateRequest;
import com.platform.web.domain.request.system.ConfigUpdateRequest;
import com.platform.web.domain.vo.system.ConfigVo;

class ConfigApiAssemblerTest
{
    @Test
    void createRequestDefaultsConfigTypeAndOnlyMapsAllowedInputFields()
    {
        ConfigCreateRequest request = new ConfigCreateRequest("验证码开关", "sys.account.captchaEnabled",
                "true", null, "登录验证码");

        SysConfig config = ConfigApiAssembler.toDomain(request);

        assertThat(config.getConfigName()).isEqualTo("验证码开关");
        assertThat(config.getConfigKey()).isEqualTo("sys.account.captchaEnabled");
        assertThat(config.getConfigValue()).isEqualTo("true");
        assertThat(config.getConfigType()).isEqualTo("N");
        assertThat(config.getCreateBy()).isNull();
        assertThat(config.getUpdateBy()).isNull();
    }

    @Test
    void updateRequestMapsIdAndEditableFields()
    {
        ConfigUpdateRequest request = new ConfigUpdateRequest(7L, "验证码开关",
                "sys.account.captchaEnabled", "false", "Y", "关闭验证码");

        SysConfig config = ConfigApiAssembler.toDomain(request);

        assertThat(config.getConfigId()).isEqualTo(7L);
        assertThat(config.getConfigType()).isEqualTo("Y");
        assertThat(config.getRemark()).isEqualTo("关闭验证码");
    }

    @Test
    void responseVoDoesNotExposeBaseEntityParams()
    {
        SysConfig config = new SysConfig();
        config.setConfigId(7L);
        config.setConfigName("验证码开关");
        config.setConfigKey("sys.account.captchaEnabled");
        config.setConfigValue("true");
        config.getParams().put("internalOnly", "value");

        ConfigVo result = ConfigApiAssembler.toVo(config);

        assertThat(result.configId()).isEqualTo(7L);
        assertThat(ConfigVo.class.getRecordComponents())
                .extracting(component -> component.getName())
                .doesNotContain("params");
    }
}
