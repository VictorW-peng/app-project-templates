package com.app.web.domain.request;

import java.lang.annotation.ElementType;
import java.lang.annotation.Retention;
import java.lang.annotation.RetentionPolicy;
import java.lang.annotation.Target;
import java.nio.charset.StandardCharsets;
import jakarta.validation.Constraint;
import jakarta.validation.ConstraintValidator;
import jakarta.validation.ConstraintValidatorContext;
import jakarta.validation.Payload;

/** 首管和 HTTP 共用密码规则。校验提示只包含固定文案，不能回显原值。 */
public final class PasswordInput implements ConstraintValidator<PasswordInput.Valid, String>
{
    public static final int MIN_LENGTH = 8;
    public static final int MAX_LENGTH = 256;
    private static final String TOO_LONG = "密码太长，UTF-8 编码后最多 72 字节。";

    @Target({ElementType.FIELD, ElementType.PARAMETER})
    @Retention(RetentionPolicy.RUNTIME)
    @Constraint(validatedBy = PasswordInput.class)
    public @interface Valid
    {
        String message() default "密码长度或编码无效";
        Class<?>[] groups() default {};
        Class<? extends Payload>[] payload() default {};
    }

    @Override
    public boolean isValid(String password, ConstraintValidatorContext context)
    {
        // 空值由 DTO 的 @NotBlank 提供对应字段的提示。
        return password == null || password.isBlank() || error(password) == null;
    }

    public static void check(String password)
    {
        String error = error(password);
        if (error != null) throw new IllegalArgumentException(error);
    }

    private static String error(String password)
    {
        if (password == null || password.isBlank()) return "密码不能为空或只包含空白字符。";
        int length = password.codePointCount(0, password.length());
        if (length < MIN_LENGTH) return "密码太短，至少需要 8 个字符。";
        if (length > MAX_LENGTH) return TOO_LONG;
        if (!StandardCharsets.UTF_8.newEncoder().canEncode(password))
            return "密码包含无法用 UTF-8 编码的字符。";
        return password.getBytes(StandardCharsets.UTF_8).length > 72 ? TOO_LONG : null;
    }
}
