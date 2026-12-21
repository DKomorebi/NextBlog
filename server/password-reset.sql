-- 已有数据库可以手动执行。只新增字段和空表，不复制注册验证码。
ALTER TABLE users ADD COLUMN IF NOT EXISTS "sessionVersion" integer NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS password_reset_codes (LIKE registration_codes INCLUDING ALL);
