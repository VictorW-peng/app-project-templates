package com.app.business.example.service;

import java.util.List;
import com.app.common.core.domain.model.LoginUser;
import com.app.common.core.service.AgentFailure;
import com.app.common.utils.SecurityUtils;

/** 派发和实际取数使用同一份只读范围。 */
public final class ToolingAccess
{
    public static final List<String> SOURCE = List.of("local", "app.business.tooling", "list_in_use_tooling");
    public static final String SCOPE = "tooling:in-use:v1";

    private ToolingAccess() {}

    public static void require(LoginUser user, Object scope)
    {
        if (!SCOPE.equals(scope) || !SecurityUtils.hasPermi(user.getPermissions(), "business:agent:use")
                || !SecurityUtils.hasPermi(user.getPermissions(), "business:example:query"))
            throw AgentFailure.denied();
    }
}
