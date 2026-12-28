ALTER TABLE app.sys_user_role
    ADD CONSTRAINT ck_reserved_admin_pair CHECK ((user_id = 1) = (role_id = 1));
