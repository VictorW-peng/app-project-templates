-- name: system.xinjing.sources
SELECT u.id AS member_id, i.subject,
       CASE WHEN u.password_hash = :marker THEN 1 ELSE 0 END AS external_only
FROM ${schema}.sys_user u
LEFT JOIN ${schema}.sys_xinjing_identity i
  ON i.member_id = u.id AND i.application = :application AND i.environment = :environment
 AND i.issuer = :issuer
WHERE u.id IN :ids AND u.is_deleted = 0
ORDER BY u.id
