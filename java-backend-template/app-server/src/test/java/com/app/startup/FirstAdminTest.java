package com.app.startup;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import com.app.common.config.XinjingSettings;
import com.app.common.utils.SecurityUtils;
import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import org.junit.jupiter.api.Test;

class FirstAdminTest {
    private static final XinjingSettings LOCAL = new XinjingSettings("local", "test", false,
            "", "", "", "", "", "", null);

    private static PreparedStatement query(boolean found) throws Exception {
        var statement = mock(PreparedStatement.class);
        var rows = mock(ResultSet.class);
        when(statement.executeQuery()).thenReturn(rows);
        when(rows.next()).thenReturn(found);
        when(rows.getString(1)).thenReturn("$2a$10$" + "a".repeat(53));
        return statement;
    }

    @Test void anotherAdministratorCanFinishDuringInput() throws Exception {
        var c = mock(Connection.class);
        var empty = query(false);
        var present = query(true);
        when(c.prepareStatement(anyString())).thenReturn(empty);
        when(c.prepareStatement(startsWith("SELECT FROM sys_role "))).thenReturn(present);
        when(c.prepareStatement("SELECT FROM sys_user")).thenReturn(empty, present);
        when(c.prepareStatement("SELECT FROM sys_user_role WHERE user_id=1 AND role_id=1")).thenReturn(present);
        when(c.prepareStatement(startsWith("SELECT password FROM sys_user"))).thenReturn(present);
        var input = mock(FirstAdmin.InputReader.class);
        when(input.read(false)).thenReturn(new FirstAdmin.Input("tester", "Test", "test-password", null));
        try (var startup = mockStatic(StartupCommand.class); var security = mockStatic(SecurityUtils.class)) {
            security.when(() -> SecurityUtils.encryptPassword("test-password")).thenAnswer(call -> {
                verify(c).commit();
                verify(c).setAutoCommit(true);
                verify(c, times(1)).setAutoCommit(false);
                verify(c, never()).prepareStatement(contains("pg_advisory"));
                return "encoded";
            });
            FirstAdmin.open(c, LOCAL, input);
            security.verify(() -> SecurityUtils.encryptPassword("test-password"));
            startup.verify(() -> StartupCommand.checkCurrent(c), times(2));
        }
        var order = inOrder(c, input);
        order.verify(c).prepareStatement("SET TRANSACTION READ ONLY");
        order.verify(c).commit();
        order.verify(c).setAutoCommit(true);
        order.verify(input).read(false);
        order.verify(c).setAutoCommit(false);
        order.verify(c).prepareStatement("SET LOCAL lock_timeout='30s'");
        order.verify(c).prepareStatement("SELECT pg_advisory_xact_lock(1095782476,1)");
        order.verify(c).prepareStatement("SELECT pg_advisory_xact_lock(1095782476,2)");
        order.verify(c).prepareStatement("SELECT FROM sys_user");
        order.verify(c).commit();
        order.verify(c).setAutoCommit(true);
        verify(c, never()).prepareStatement(startsWith("INSERT"));
    }

    @Test void rejectsReservedPrefixBeforeLocking() throws Exception {
        var c = mock(Connection.class);
        var empty = query(false);
        var present = query(true);
        when(c.prepareStatement(anyString())).thenReturn(empty);
        when(c.prepareStatement(startsWith("SELECT FROM sys_role "))).thenReturn(present);
        try (var startup = mockStatic(StartupCommand.class)) {
            var error = assertThrows(IllegalStateException.class, () -> FirstAdmin.open(c, LOCAL,
                    link -> new FirstAdmin.Input("Xj-admin", "Test", "test-password", null)));
            assertEquals("admin", error.getMessage());
            startup.verify(() -> StartupCommand.checkCurrent(c));
        }
        verify(c, never()).prepareStatement(contains("pg_advisory"));
    }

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

    @Test void passwordLengthCountsUnicodeCodePoints() {
        var attempts = List.of("😀".repeat(7).toCharArray(), "😀".repeat(8).toCharArray()).iterator();
        var prompts = new ArrayList<String>();
        assertEquals("😀".repeat(8), FirstAdmin.readPassword(prompt -> {
            prompts.add(prompt);
            return attempts.next();
        }));
        assertTrue(prompts.get(1).contains("太短"));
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
