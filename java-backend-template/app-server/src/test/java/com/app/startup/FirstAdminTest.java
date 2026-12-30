package com.app.startup;

import static org.junit.jupiter.api.Assertions.*;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;

class FirstAdminTest {
    @Test void retryOnlyPasswordWithSpecificHintsAndClearEachBuffer() {
        var inputs = List.of("        ".toCharArray(), "short".toCharArray(),
                "密".repeat(25).toCharArray(), "密".repeat(24).toCharArray());
        var prompts = new ArrayList<String>();
        String password = FirstAdmin.readPassword(prompt -> {
            prompts.add(prompt);
            return inputs.get(prompts.size() - 1);
        });
        assertEquals("密".repeat(24), password);
        assertEquals(4, prompts.size());
        assertTrue(prompts.get(0).contains("至少 8 个字符"));
        assertTrue(prompts.get(0).contains("UTF-8 最多 72 字节"));
        assertTrue(prompts.get(1).contains("空白"));
        assertTrue(prompts.get(2).contains("太短"));
        assertTrue(prompts.get(3).contains("太长"));
        assertTrue(prompts.get(3).contains("72 字节"));
        for (String prompt : prompts) {
            assertTrue(prompt.contains("不回显"));
            assertFalse(prompt.contains("short"));
            assertFalse(prompt.contains("密密"));
        }
        for (char[] input : inputs) assertArrayEquals(new char[input.length], input);
    }

    @Test void acceptEightCharactersWithoutTrimming() {
        var attempts = List.of(" abcdef ".toCharArray()).iterator();
        assertEquals(" abcdef ", FirstAdmin.readPassword(prompt -> attempts.next()));
    }

    @Test void distinguishEncodingErrorsFromLongPasswords() {
        var attempts = List.of("abcdefg\uD800".toCharArray(), "a".repeat(257).toCharArray(),
                "a".repeat(72).toCharArray()).iterator();
        var prompts = new ArrayList<String>();
        assertEquals("a".repeat(72), FirstAdmin.readPassword(prompt -> {
            prompts.add(prompt);
            return attempts.next();
        }));
        assertTrue(prompts.get(1).contains("无法用 UTF-8 编码"));
        assertTrue(prompts.get(2).contains("太长"));
    }

    @Test void stopOnEndOfInputAfterInvalidPassword() {
        var attempts = Arrays.asList("short".toCharArray(), null).iterator();
        var error = assertThrows(FirstAdmin.PasswordError.class, () ->
                FirstAdmin.readPassword(prompt -> attempts.next()));
        assertTrue(error.getMessage().contains("取消"));
        assertFalse(error.getMessage().contains("short"));
    }
}
