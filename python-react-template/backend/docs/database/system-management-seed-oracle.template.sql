-- System management seed template for Oracle 12c+. DBA/operator input only.
-- Replace every REPLACE_WITH_* value before execution and review the resulting SQL.
-- password_hash must use the application's scrypt format; never store a plaintext password.
-- Execute as the application schema owner. This file is intentionally not auto-executed.

DECLARE
    v_dept_id NUMBER;
    v_role_id NUMBER;
    v_system_menu_id NUMBER;
    v_user_menu_id NUMBER;
    v_role_menu_id NUMBER;
    v_dept_menu_id NUMBER;
    v_menu_menu_id NUMBER;
    v_all_perm_menu_id NUMBER;
    v_user_id NUMBER;
BEGIN
    INSERT INTO sys_department (
        parent_id, dept_name, order_num, status,
        created_at, updated_at, created_by, updated_by, is_deleted
    ) VALUES (
        0, 'REPLACE_WITH_COMPANY_NAME', 0, 1,
        CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'bootstrap', 'bootstrap', 0
    ) RETURNING id INTO v_dept_id;

    INSERT INTO sys_role (
        role_key, role_name, status, data_scope, remark,
        created_at, updated_at, created_by, updated_by, is_deleted
    ) VALUES (
        'admin', 'REPLACE_WITH_ADMIN_ROLE_NAME', 1, 'all',
        'REPLACE_WITH_ADMIN_ROLE_REMARK',
        CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'bootstrap', 'bootstrap', 0
    ) RETURNING id INTO v_role_id;

    INSERT INTO sys_menu (
        parent_id, menu_name, menu_type, path, component, permission, icon,
        order_num, visible, status, created_at, updated_at, created_by, updated_by, is_deleted
    ) VALUES (
        0, 'REPLACE_WITH_SYSTEM_MENU_NAME', 'M', '/system', NULL, NULL, 'setting',
        900, 1, 1, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'bootstrap', 'bootstrap', 0
    ) RETURNING id INTO v_system_menu_id;

    INSERT INTO sys_menu (
        parent_id, menu_name, menu_type, path, component, permission, icon,
        order_num, visible, status, created_at, updated_at, created_by, updated_by, is_deleted
    ) VALUES (
        v_system_menu_id, 'REPLACE_WITH_USER_MENU_NAME', 'C', '/system/users', NULL,
        'system:user:list', 'team', 10, 1, 1,
        CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'bootstrap', 'bootstrap', 0
    ) RETURNING id INTO v_user_menu_id;

    INSERT INTO sys_menu (
        parent_id, menu_name, menu_type, path, component, permission, icon,
        order_num, visible, status, created_at, updated_at, created_by, updated_by, is_deleted
    ) VALUES (
        v_system_menu_id, 'REPLACE_WITH_ROLE_MENU_NAME', 'C', '/system/roles', NULL,
        'system:role:list', 'safety', 20, 1, 1,
        CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'bootstrap', 'bootstrap', 0
    ) RETURNING id INTO v_role_menu_id;

    INSERT INTO sys_menu (
        parent_id, menu_name, menu_type, path, component, permission, icon,
        order_num, visible, status, created_at, updated_at, created_by, updated_by, is_deleted
    ) VALUES (
        v_system_menu_id, 'REPLACE_WITH_DEPARTMENT_MENU_NAME', 'C', '/system/departments', NULL,
        'system:dept:list', 'cluster', 30, 1, 1,
        CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'bootstrap', 'bootstrap', 0
    ) RETURNING id INTO v_dept_menu_id;

    INSERT INTO sys_menu (
        parent_id, menu_name, menu_type, path, component, permission, icon,
        order_num, visible, status, created_at, updated_at, created_by, updated_by, is_deleted
    ) VALUES (
        v_system_menu_id, 'REPLACE_WITH_MENU_MANAGEMENT_NAME', 'C', '/system/menus', NULL,
        'system:menu:list', 'menu', 40, 1, 1,
        CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'bootstrap', 'bootstrap', 0
    ) RETURNING id INTO v_menu_menu_id;

    INSERT INTO sys_menu (
        parent_id, menu_name, menu_type, path, component, permission, icon,
        order_num, visible, status, created_at, updated_at, created_by, updated_by, is_deleted
    ) VALUES (
        v_system_menu_id, 'REPLACE_WITH_ALL_PERMISSION_NAME', 'F', NULL, NULL,
        '*:*:*', 'key', 0, 0, 1,
        CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'bootstrap', 'bootstrap', 0
    ) RETURNING id INTO v_all_perm_menu_id;

    INSERT ALL
        INTO sys_role_menu (role_id, menu_id, created_by, updated_by, is_deleted)
            VALUES (v_role_id, v_system_menu_id, 'bootstrap', 'bootstrap', 0)
        INTO sys_role_menu (role_id, menu_id, created_by, updated_by, is_deleted)
            VALUES (v_role_id, v_user_menu_id, 'bootstrap', 'bootstrap', 0)
        INTO sys_role_menu (role_id, menu_id, created_by, updated_by, is_deleted)
            VALUES (v_role_id, v_role_menu_id, 'bootstrap', 'bootstrap', 0)
        INTO sys_role_menu (role_id, menu_id, created_by, updated_by, is_deleted)
            VALUES (v_role_id, v_dept_menu_id, 'bootstrap', 'bootstrap', 0)
        INTO sys_role_menu (role_id, menu_id, created_by, updated_by, is_deleted)
            VALUES (v_role_id, v_menu_menu_id, 'bootstrap', 'bootstrap', 0)
        INTO sys_role_menu (role_id, menu_id, created_by, updated_by, is_deleted)
            VALUES (v_role_id, v_all_perm_menu_id, 'bootstrap', 'bootstrap', 0)
    SELECT 1 FROM dual;

    INSERT INTO sys_user (
        username, password_hash, display_name, email, phone, status, dept_id,
        created_at, updated_at, created_by, updated_by, is_deleted
    ) VALUES (
        'REPLACE_WITH_ADMIN_USERNAME', 'REPLACE_WITH_SCRYPT_PASSWORD_HASH',
        'REPLACE_WITH_ADMIN_DISPLAY_NAME', NULL, NULL, 1, v_dept_id,
        CURRENT_TIMESTAMP, CURRENT_TIMESTAMP, 'bootstrap', 'bootstrap', 0
    ) RETURNING id INTO v_user_id;

    INSERT INTO sys_user_role (user_id, role_id, created_by, updated_by, is_deleted)
    VALUES (v_user_id, v_role_id, 'bootstrap', 'bootstrap', 0);

    COMMIT;
END;
/
