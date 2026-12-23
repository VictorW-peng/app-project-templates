package com.platform.web.assembler;

import static org.assertj.core.api.Assertions.assertThat;
import org.junit.jupiter.api.Test;
import com.platform.common.core.domain.entity.SysUser;
import com.platform.web.domain.request.system.UserCreateRequest;
import com.platform.web.domain.vo.system.UserVo;

class UserApiAssemblerTest
{
    @Test
    void createRequestOnlyMapsAllowedInputFields()
    {
        UserCreateRequest request = new UserCreateRequest(10L, "tester", "测试用户", "a@example.com",
                "13800000000", "0", "plain-password", "0", new Long[] { 2L }, new Long[0], "remark");

        SysUser user = UserApiAssembler.toDomain(request);

        assertThat(user.getUserName()).isEqualTo("tester");
        assertThat(user.getPassword()).isEqualTo("plain-password");
        assertThat(user.getCreateBy()).isNull();
        assertThat(user.getLoginIp()).isNull();
        assertThat(user.getDelFlag()).isNull();
    }

    @Test
    void responseVoDoesNotExposePasswordOrDeleteFlag()
    {
        SysUser user = new SysUser();
        user.setUserId(7L);
        user.setUserName("tester");
        user.setPassword("secret");
        user.setDelFlag("0");

        UserVo result = UserApiAssembler.toVo(user);

        assertThat(result.userId()).isEqualTo(7L);
        assertThat(UserVo.class.getRecordComponents())
                .extracting(component -> component.getName())
                .doesNotContain("password", "delFlag", "params");
    }
}
