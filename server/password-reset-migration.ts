import { readFileSync } from "node:fs";
import type { MigrationInterface, QueryRunner } from "typeorm";

export class PasswordReset1797800000000 implements MigrationInterface {
  async up(q: QueryRunner) {
    await q.query(readFileSync("server/password-reset.sql", "utf8"));
  }
  async down(q: QueryRunner) {
    await q.query('DROP TABLE password_reset_codes; ALTER TABLE users DROP COLUMN "sessionVersion"');
  }
}
