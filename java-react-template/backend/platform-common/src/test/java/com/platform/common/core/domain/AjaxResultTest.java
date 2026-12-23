package com.platform.common.core.domain;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import org.junit.jupiter.api.Test;
import com.platform.common.error.CommonErrorCode;

class AjaxResultTest
{
    @Test
    void errorContainsStableMachineReadableCode()
    {
        AjaxResult result = AjaxResult.error(CommonErrorCode.INVALID_ARGUMENT, "字段格式错误");

        assertEquals(400, result.get(AjaxResult.CODE_TAG));
        assertEquals("COMMON.INVALID_ARGUMENT", result.get(AjaxResult.ERROR_CODE_TAG));
        assertEquals("字段格式错误", result.get(AjaxResult.MSG_TAG));
    }

    @Test
    void successContractRemainsBackwardCompatible()
    {
        AjaxResult result = AjaxResult.success("ok");

        assertEquals(200, result.get(AjaxResult.CODE_TAG));
        assertFalse(result.containsKey(AjaxResult.ERROR_CODE_TAG));
    }
}
