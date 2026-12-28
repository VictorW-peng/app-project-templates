LOCK TABLE app.sys_menu IN SHARE ROW EXCLUSIVE MODE;
DO $guard$
BEGIN
    IF EXISTS (SELECT 1 FROM app.sys_menu WHERE id=10 OR permission='business:agent:use') THEN
        RAISE EXCEPTION 'Agent permission ID or code conflict';
    END IF;
END;
$guard$;
INSERT INTO app.sys_menu (id, menu_name, menu_type, permission, visible, created_by, updated_by)
VALUES (10, 'business:agent:use', 'F', 'business:agent:use', 0, 'bootstrap', 'bootstrap');
