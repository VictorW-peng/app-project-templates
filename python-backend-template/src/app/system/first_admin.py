"""First enrollment is a local deployment action, never an HTTP operation."""
import getpass
import os
from pathlib import Path
import re
import sys
from uuid import uuid4
import warnings

from sqlalchemy import text

from app.db.startup.target import inspect, read_json, require
from app.system.security import hash_password, password_error
from app.system.xinjing_ticket import subject, TicketVerifier


def _local(settings):
    return settings.auth_login_mode == "local" or settings.app.env == "local" or 1 in settings.local_member_ids


def ready(conn, settings):
    if settings.xj_entry_enabled:
        TicketVerifier(settings)
    require(conn.scalar(text("""
        SELECT 1 FROM app.sys_role WHERE id=1 AND role_key='admin' AND status=1 AND is_deleted=0
    """)), "admin")
    if not conn.scalar(text("SELECT 1 FROM app.sys_user LIMIT 1")):
        require(not conn.scalar(text("SELECT 1 FROM app.sys_user_role LIMIT 1"))
                and not conn.scalar(text("SELECT 1 FROM app.sys_xinjing_identity LIMIT 1")), "admin")
        return False
    links = conn.execute(text("""
        SELECT user_id,role_id FROM app.sys_user_role WHERE user_id=1 OR role_id=1
    """)).all()
    require(links == [(1, 1)], "admin")
    password = conn.scalar(text("""
        SELECT password_hash FROM app.sys_user WHERE id=1 AND status=1 AND is_deleted=0
    """))
    require(password and re.fullmatch(r"scrypt\$16384\$8\$1\$[A-Za-z0-9_-]{22}\$[A-Za-z0-9_-]{43}", password), "admin")
    if not _local(settings):
        require(settings.xj_entry_enabled, "admin")
        subject(conn.scalar(text("""
            SELECT subject FROM app.sys_xinjing_identity WHERE application=:app AND environment=:env
            AND member_id=1 AND issuer='xinjing'
        """), dict(app=settings.app.service_name, env=settings.app.env)))
    return True


class EnrollmentError(Exception):
    """Only static, safe enrollment guidance may be displayed by the CLI."""


def _read_password() -> str:
    prompt = "首位管理员密码（至少 8 个字符，UTF-8 最多 72 字节，输入不回显）："
    with warnings.catch_warnings():
        warnings.simplefilter("error", getpass.GetPassWarning)
        while True:
            try:
                password = getpass.getpass(prompt)
            except getpass.GetPassWarning:
                raise EnrollmentError("当前终端无法隐藏密码输入。") from None
            error = password_error(password)
            if not error:
                return password
            prompt = f"{error}请重新输入密码（输入不回显）："


def _enrollment(link: bool) -> dict[str, str]:
    if "FIRST_ADMIN_FILE" in os.environ:
        path = Path(os.environ["FIRST_ADMIN_FILE"]).absolute()
        require(not any(p.is_symlink() or p.is_junction() for p in (path, *path.parents)), "admin")
        if os.name == "posix":
            require(path.stat().st_uid == os.geteuid() and not path.stat().st_mode & 0o077, "admin")
        data = read_json(path)
        require(set(data) - {"xinjing_subject"} == {"username", "display_name", "password"}, "admin")
        if error := password_error(data["password"]):
            raise EnrollmentError(f"请检查 FIRST_ADMIN_FILE。{error}")
    else:
        require(sys.stdin.isatty() and os.getenv("STARTUP_MACHINE_RESULT") != "1", "admin")
        try:
            data = dict(username=input("首位管理员用户名："), display_name=input("显示名称："))
            if link:
                data["xinjing_subject"] = input("已核准的芯境 subject：")
            data["password"] = _read_password()
        except (EOFError, KeyboardInterrupt):
            raise EnrollmentError("已取消输入。") from None
    require(all(isinstance(v, str) and v.strip() for v in data.values()), "admin")
    require(data["username"].strip() == data["username"] and len(data["username"]) <= 30
            and not data["username"].lower().startswith("xj-")
            and len(data["display_name"]) <= 128, "admin")
    require(not link or "xinjing_subject" in data, "admin")
    return data


def _check_current(conn, settings):
    target = inspect(conn, settings.app.env)
    if settings.database_migration_mode == "disabled":
        target.external(conn)
    else:
        target.validate(conn)


def enroll(conn, settings):
    with conn.begin():
        conn.exec_driver_sql("SET TRANSACTION READ ONLY")
        _check_current(conn, settings)
        if ready(conn, settings):
            return

    link = not _local(settings)
    require(not link or settings.xj_entry_enabled, "admin")
    data = _enrollment(link)
    xinjing_subject = None
    if "xinjing_subject" in data:
        require(settings.xj_entry_enabled, "admin")
        xinjing_subject = subject(data["xinjing_subject"])
    password_hash = hash_password(data["password"])

    with conn.begin():
        conn.exec_driver_sql("SET LOCAL lock_timeout='30s'")
        conn.exec_driver_sql("SELECT pg_advisory_xact_lock(1095782476,1)")
        conn.exec_driver_sql("SELECT pg_advisory_xact_lock(1095782476,2)")
        _check_current(conn, settings)
        if ready(conn, settings):
            return
        conn.execute(text("""
            INSERT INTO app.sys_user(id,username,display_name,password_hash,created_by,updated_by)
            VALUES(1,:username,:display_name,:password_hash,'bootstrap','bootstrap')
        """), dict(username=data["username"], display_name=data["display_name"],
                   password_hash=password_hash))
        conn.execute(text("""
            INSERT INTO app.sys_user_role(user_id,role_id,created_by,updated_by)
            VALUES(1,1,'bootstrap','bootstrap')
        """))
        scope = dict(app=settings.app.service_name, env=settings.app.env)
        if xinjing_subject is not None:
            conn.execute(text("""
                INSERT INTO app.sys_xinjing_identity(application,environment,issuer,subject,member_id)
                VALUES(:app,:env,'xinjing',:subject,1)
            """), dict(**scope, subject=xinjing_subject))
        conn.execute(text("""
            INSERT INTO app.sys_access_audit(occurred_at,application,environment,request_id,action_key,target_id,http_status)
            VALUES(CURRENT_TIMESTAMP,:app,:env,:request,'first-admin',1,200)
        """), dict(**scope, request=str(uuid4())))
        require(ready(conn, settings), "admin")
