package com.app.web.domain.request;

import java.nio.charset.StandardCharsets;

public final class PasswordInput
{
    private PasswordInput() {}

    public static void check(String password)
    {
        if (password != null && (password.getBytes(StandardCharsets.UTF_8).length > 72
                || !StandardCharsets.UTF_8.newEncoder().canEncode(password)))
            throw new IllegalArgumentException("Invalid password length or encoding");
    }
}
