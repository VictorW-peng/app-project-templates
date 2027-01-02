package com.app.startup;

import static com.app.startup.DatabaseTarget.*;
import static com.app.startup.Migration.*;

import com.app.common.config.XinjingSettings;
import com.app.common.core.domain.entity.SysUser;
import com.app.common.utils.SecurityUtils;
import com.app.core.web.service.XinjingTicketVerifier;
import com.app.web.domain.request.PasswordInput;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.attribute.PosixFileAttributeView;
import java.sql.Connection;
import java.time.Clock;
import java.util.Arrays;
import java.util.Locale;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;

/** No HTTP endpoint. An empty environment is the only permitted initialization state. */
final class FirstAdmin
{
    record Input(String username, String display_name, String password, String xinjing_subject) {}

    @FunctionalInterface
    interface InputReader
    {
        Input read(boolean link) throws Exception;
    }

    static final class PasswordError extends IllegalArgumentException
    {
        private PasswordError(String message) { super(message); }
    }

    private static String setting(String key)
    {
        return java.util.Objects.toString(StartupEnvironment.get(key),"");
    }

    static XinjingSettings channel() throws Exception
    {
        String ids = setting("XJ_LOCAL_MEMBER_IDS");
        Set<Long> local = ids.isBlank() ? Set.of() :
            Arrays.stream(ids.split(",",-1)).map(Long::valueOf).collect(Collectors.toSet());
        var settings = new XinjingSettings(StartupEnvironment.get("AUTH_LOGIN_MODE"),
            required("APP_ENV"),Boolean.parseBoolean(setting("XJ_ENTRY_ENABLED")),setting("XJ_PUBLIC_KEY_FILE"),
            setting("XJ_KID"),setting("XJ_AUDIENCE"),setting("XJ_RESOURCE_CODE"),setting("XJ_FIRST_VISIT"),
            setting("XJ_BASE_ROLE_KEY"),local);
        if (settings.entryEnabled()) new XinjingTicketVerifier(settings, Clock.systemUTC());
        return settings;
    }

    private static boolean passwordAllowed(XinjingSettings channel, String hash)
    {
        var user = new SysUser();
        user.setUserId(1L);
        user.setPassword(hash);
        return channel.permitsPassword(user);
    }

    private static Input input(boolean link) throws Exception
    {
        String file = System.getenv("FIRST_ADMIN_FILE");
        if (file != null)
        {
            Path path = Path.of(file).toAbsolutePath().normalize();
            for (Path p=path; p!=null; p=p.getParent()) require(!Files.isSymbolicLink(p),"admin");
            require(Files.isRegularFile(path) && Files.size(path) <= 16384,"admin");
            if (Files.getFileAttributeView(path,PosixFileAttributeView.class) != null)
                require(Files.getPosixFilePermissions(path).stream().allMatch(x -> x.name().startsWith("OWNER_")),"admin");
            var admin = JSON.readValue(path.toFile(),Input.class);
            require(admin != null,"admin");
            checkPassword(admin.password);
            return admin;
        }
        var terminal = System.console();
        require(terminal != null && !"1".equals(System.getenv("STARTUP_MACHINE_RESULT")),"admin");
        String name = terminal.readLine("首位管理员用户名：");
        String display = terminal.readLine("显示名称：");
        String subject = link ? terminal.readLine("已核准的芯境 subject：") : null;
        return new Input(name, display, readPassword(terminal::readPassword), subject);
    }

    private static void checkPassword(String password)
    {
        try
        {
            PasswordInput.check(password);
        }
        catch (IllegalArgumentException invalid)
        {
            throw new PasswordError(invalid.getMessage());
        }
    }

    static String readPassword(Function<String, char[]> read)
    {
        String prompt = "首位管理员密码（至少 8 个字符，UTF-8 最多 72 字节，输入不回显）：";
        while (true)
        {
            char[] chars = read.apply(prompt);
            if (chars == null) throw new PasswordError("已取消密码输入。");
            try
            {
                String password = new String(chars);
                checkPassword(password);
                return password;
            }
            catch (PasswordError invalid)
            {
                prompt = invalid.getMessage() + "请重新输入密码（输入不回显）：";
            }
            finally { Arrays.fill(chars, '\0'); }
        }
    }

    static boolean ready(Connection c, XinjingSettings channel) throws Exception
    {
        require(exists(c,"SELECT FROM sys_role WHERE role_id=1 AND role_key='admin' AND status='0' AND del_flag='0'"),"admin");
        if (!exists(c,"SELECT FROM sys_user"))
        {
            require(!exists(c,"SELECT FROM sys_user_role") && !exists(c,"SELECT FROM sys_xinjing_identity"),"admin");
            return false;
        }
        require(exists(c,"SELECT FROM sys_user_role WHERE user_id=1 AND role_id=1")
            && !exists(c,"SELECT FROM sys_user_role WHERE (user_id=1)<>(role_id=1)"),"admin");
        String hash = scalar(c,"SELECT password FROM sys_user WHERE user_id=1 AND status='0' AND del_flag='0'");
        require(hash != null && hash.matches("[$]2[aby][$][0-9]{2}[$][./A-Za-z0-9]{53}"),"admin");
        if (!passwordAllowed(channel,hash))
        {
            require(channel.entryEnabled(),"admin");
            require(XinjingSettings.validSubject(scalar(c,
                "SELECT subject FROM sys_xinjing_identity WHERE member_id=1 AND issuer='xinjing'")),"admin");
        }
        return true;
    }

    static void open(Connection c) throws Exception
    {
        open(c, channel(), FirstAdmin::input);
    }

    static void open(Connection c, XinjingSettings channel, InputReader input) throws Exception
    {
        c.setAutoCommit(false);
        try
        {
            execute(c,"SET TRANSACTION READ ONLY");
            StartupCommand.checkCurrent(c);
            boolean available = ready(c,channel);
            c.commit();
            if (available) return;
        }
        catch (Exception error) { c.rollback(); throw error; }
        finally { c.setAutoCommit(true); }

        boolean link = !passwordAllowed(channel,"pending");
        require(!link || channel.entryEnabled(),"admin");
        var admin = input.read(link);
        require(admin.username != null && admin.username.equals(admin.username.strip())
            && !admin.username.isBlank() && admin.username.length() <= 30
            && !admin.username.toLowerCase(Locale.ROOT).startsWith("xj-")
            && admin.display_name != null && !admin.display_name.isBlank() && admin.display_name.length() <= 30,"admin");
        if (link || admin.xinjing_subject != null)
            require(channel.entryEnabled() && XinjingSettings.validSubject(admin.xinjing_subject),"admin");
        String passwordHash = SecurityUtils.encryptPassword(admin.password);

        c.setAutoCommit(false);
        try
        {
            execute(c,"SET LOCAL lock_timeout='30s'");
            execute(c,"SELECT pg_advisory_xact_lock(1095782476,1)");
            execute(c,"SELECT pg_advisory_xact_lock(1095782476,2)");
            StartupCommand.checkCurrent(c);
            if (!ready(c,channel))
            {
                execute(c,"""
                    INSERT INTO sys_user(user_id,dept_id,user_name,nick_name,password,pwd_update_date,create_by,create_time)
                    VALUES(1,100,?,?,?,CURRENT_TIMESTAMP,'bootstrap',CURRENT_TIMESTAMP)
                    """,admin.username,admin.display_name,passwordHash);
                execute(c,"INSERT INTO sys_user_role(user_id,role_id) VALUES (1,1)");
                if (admin.xinjing_subject != null)
                    execute(c,"INSERT INTO sys_xinjing_identity(issuer,subject,member_id) VALUES ('xinjing',?,1)",admin.xinjing_subject);
                execute(c,"INSERT INTO sys_oper_log(title,oper_name,oper_time) VALUES ('first-admin','bootstrap',CURRENT_TIMESTAMP)");
                require(ready(c,channel),"admin");
            }
            c.commit();
        }
        catch (Exception error) { c.rollback(); throw error; }
        finally { c.setAutoCommit(true); }
    }
}
