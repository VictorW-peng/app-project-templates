-- 已部署首批应用追加助手时由 DBA 单独审核执行。先确认目标 schema、编号和权限码均未占用。
-- 与空库种子二选一，不修改序列或现有角色。冲突中止，禁止覆盖。
BEGIN;
LOCK TABLE sys_menu IN SHARE ROW EXCLUSIVE MODE;
DO $$
BEGIN
    IF EXISTS (SELECT 1 FROM sys_menu WHERE menu_id = 1048 OR perms = 'business:agent:use') THEN
        RAISE EXCEPTION 'Agent permission ID or code already exists';
    END IF;
END;
$$;
INSERT INTO sys_menu
    (menu_id, menu_name, parent_id, order_num, path, component, is_frame, is_cache,
     menu_type, visible, status, perms, icon, create_by, create_time, remark)
VALUES
    (1048, '使用助手', 0, 2, '', '', 1, 0, 'F', '0', '0', 'business:agent:use', '#', 'system', CURRENT_TIMESTAMP, '');
COMMIT;
