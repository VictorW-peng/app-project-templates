package com.app.common.config;

import java.nio.CharBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.boot.context.properties.ConfigurationProperties;
import com.app.common.core.domain.entity.SysUser;

@ConfigurationProperties("app.xinjing")
public record XinjingSettings(String mode, String environment, boolean entryEnabled, String publicKeyFile,
        String kid, String audience, String resourceCode, String firstVisit, String baseRoleKey, Set<Long> localMemberIds)
{
    public static final String PRELINK_SUBJECT = "^\\S(?:[\\s\\S]*\\S)?(?![\\s\\S])";
    public static final String NO_PASSWORD = "!xinjing";
    private static final int MAX_SUBJECT_BYTES = 1024;
    private static final Pattern SUBJECT = Pattern.compile(PRELINK_SUBJECT, Pattern.UNICODE_CHARACTER_CLASS);

    /** 首跳与预关联共用的本地存储约束。保持原值，不替换无法编码的字符。 */
    public static boolean validSubject(String subject)
    {
        if (subject == null || subject.length() > MAX_SUBJECT_BYTES || subject.indexOf('\0') >= 0
                || !SUBJECT.matcher(subject).matches()) return false;
        try
        {
            return StandardCharsets.UTF_8.newEncoder().encode(CharBuffer.wrap(subject)).remaining() <= MAX_SUBJECT_BYTES;
        }
        catch (CharacterCodingException invalid) { return false; }
    }

    public XinjingSettings
    {
        localMemberIds = localMemberIds == null ? Set.of() : Set.copyOf(localMemberIds);
        if (!List.of("local", "xinjing").contains(mode) || entryEnabled && !"xinjing".equals(mode)
                || localMemberIds.stream().anyMatch(id -> id < 1)
                || "xinjing".equals(mode) && !List.of("pending", "prelinked", "base_role").contains(firstVisit)
                || entryEnabled && (publicKeyFile.isBlank() || kid.isBlank() || audience.isBlank()
                        || resourceCode.isBlank() || "base_role".equals(firstVisit) && baseRoleKey.isBlank()))
            throw new IllegalArgumentException("Invalid Xinjing configuration");
    }

    public boolean connected() { return "xinjing".equals(mode); }

    public boolean permitsPassword(SysUser user)
    {
        return user != null && user.getPassword() != null && !user.getPassword().isBlank()
                && !NO_PASSWORD.equals(user.getPassword())
                && (!connected() || "local".equals(environment) || localMemberIds.contains(user.getUserId()));
    }
}
