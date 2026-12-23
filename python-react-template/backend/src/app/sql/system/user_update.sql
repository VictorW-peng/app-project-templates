-- name: system.user.update
UPDATE ${schema}.sys_user
SET display_name = COALESCE(:display_name, display_name),
    email = COALESCE(:email, email),
    phone = COALESCE(:phone, phone),
    status = COALESCE(:status, status),
    dept_id = COALESCE(:dept_id, dept_id),
    updated_at = CURRENT_TIMESTAMP,
    updated_by = :actor_id
WHERE id = :user_id
  AND is_deleted = 0
