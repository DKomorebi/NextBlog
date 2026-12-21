import "reflect-metadata";
import { PasswordReset1797800000000 } from "./password-reset-migration";
import "dotenv/config";
import { DataSource } from "typeorm";
import { UserEntity, ArticleEntity, CommentEntity } from "./entities";
import { Initial1795000000000 } from "./migration";
import { RegistrationCodes1795392000000 } from "./registration-migration";
export function createDatabase(url = process.env.DATABASE_URL) {
  if (!url) throw new Error("请在 .env 中设置 DATABASE_URL");
  return new DataSource({
    type: "postgres",
    url,
    entities: [UserEntity, ArticleEntity, CommentEntity],
    migrations: [Initial1795000000000, RegistrationCodes1795392000000, PasswordReset1797800000000],
    synchronize: false,
    logging: false,
  });
}
