-- DBA only. Supply a reviewed local username and scrypt password hash in a protected copy.
-- Run once in a new application schema. Abort on error. Do not log inputs.
BEGIN;
DO $seed$
DECLARE
    v_username VARCHAR(64) := 'REPLACE_WITH_ADMIN_USERNAME';
    v_hash VARCHAR(512) := 'REPLACE_WITH_ADMIN_PASSWORD_HASH';
BEGIN
    IF v_username IS NULL OR TRIM(v_username) IS NULL OR LENGTH(TRIM(v_username)) NOT BETWEEN 1 AND 30
       OR TRIM(v_username) <> v_username OR UPPER(v_username) LIKE 'REPLACE%WITH%'
       OR v_hash IS NULL OR v_hash !~ '^scrypt[$]16384[$]8[$]1[$][A-Za-z0-9_-]{22}[$][A-Za-z0-9_-]{43}$' THEN
        RAISE EXCEPTION 'Supply a valid administrator and password hash';
    END IF;

    INSERT INTO app.sys_user (id, username, display_name, password_hash, created_by, updated_by)
    VALUES (1, v_username, '应用管理员', v_hash, 'bootstrap', 'bootstrap');
    INSERT INTO app.sys_role (id, role_key, role_name, created_by, updated_by)
    VALUES (1, 'admin', '应用管理员', 'bootstrap', 'bootstrap');
    INSERT INTO app.sys_role (id, role_key, role_name, created_by, updated_by)
    VALUES (2, 'member-manager', '成员管理员', 'bootstrap', 'bootstrap');
    INSERT INTO app.sys_role (id, role_key, role_name, created_by, updated_by)
    VALUES (3, 'role-manager', '角色管理员', 'bootstrap', 'bootstrap');
    INSERT INTO app.sys_user_role (user_id, role_id, created_by, updated_by)
    VALUES (1, 1, 'bootstrap', 'bootstrap');

    INSERT INTO app.sys_menu (id, menu_name, menu_type, permission, visible, created_by, updated_by)
    VALUES (1, '*:*:*', 'F', '*:*:*', 0, 'bootstrap', 'bootstrap');
    INSERT INTO app.sys_menu (id, menu_name, menu_type, permission, visible, created_by, updated_by)
    VALUES (2, 'system:user:list', 'F', 'system:user:list', 0, 'bootstrap', 'bootstrap');
    INSERT INTO app.sys_menu (id, menu_name, menu_type, permission, visible, created_by, updated_by)
    VALUES (3, 'system:user:add', 'F', 'system:user:add', 0, 'bootstrap', 'bootstrap');
    INSERT INTO app.sys_menu (id, menu_name, menu_type, permission, visible, created_by, updated_by)
    VALUES (4, 'system:user:edit', 'F', 'system:user:edit', 0, 'bootstrap', 'bootstrap');
    INSERT INTO app.sys_menu (id, menu_name, menu_type, permission, visible, created_by, updated_by)
    VALUES (5, 'system:user:status', 'F', 'system:user:status', 0, 'bootstrap', 'bootstrap');
    INSERT INTO app.sys_menu (id, menu_name, menu_type, permission, visible, created_by, updated_by)
    VALUES (6, 'system:role:list', 'F', 'system:role:list', 0, 'bootstrap', 'bootstrap');
    INSERT INTO app.sys_menu (id, menu_name, menu_type, permission, visible, created_by, updated_by)
    VALUES (7, 'system:role:add', 'F', 'system:role:add', 0, 'bootstrap', 'bootstrap');
    INSERT INTO app.sys_menu (id, menu_name, menu_type, permission, visible, created_by, updated_by)
    VALUES (8, 'system:role:edit', 'F', 'system:role:edit', 0, 'bootstrap', 'bootstrap');
    INSERT INTO app.sys_menu (id, menu_name, menu_type, permission, visible, created_by, updated_by)
    VALUES (9, 'business:example:query', 'F', 'business:example:query', 0, 'bootstrap', 'bootstrap');
    INSERT INTO app.sys_menu (id, menu_name, menu_type, permission, visible, created_by, updated_by)
    VALUES (10, 'business:agent:use', 'F', 'business:agent:use', 0, 'bootstrap', 'bootstrap');
    INSERT INTO app.sys_role_menu (role_id, menu_id, created_by, updated_by)
    VALUES (1, 1, 'bootstrap', 'bootstrap');
    INSERT INTO app.sys_role_menu (role_id, menu_id, created_by, updated_by)
    VALUES (2, 2, 'bootstrap', 'bootstrap');
    INSERT INTO app.sys_role_menu (role_id, menu_id, created_by, updated_by)
    VALUES (2, 3, 'bootstrap', 'bootstrap');
    INSERT INTO app.sys_role_menu (role_id, menu_id, created_by, updated_by)
    VALUES (2, 4, 'bootstrap', 'bootstrap');
    INSERT INTO app.sys_role_menu (role_id, menu_id, created_by, updated_by)
    VALUES (2, 5, 'bootstrap', 'bootstrap');
    INSERT INTO app.sys_role_menu (role_id, menu_id, created_by, updated_by)
    VALUES (3, 6, 'bootstrap', 'bootstrap');
    INSERT INTO app.sys_role_menu (role_id, menu_id, created_by, updated_by)
    VALUES (3, 7, 'bootstrap', 'bootstrap');
    INSERT INTO app.sys_role_menu (role_id, menu_id, created_by, updated_by)
    VALUES (3, 8, 'bootstrap', 'bootstrap');
END;
$seed$;
COMMIT;
