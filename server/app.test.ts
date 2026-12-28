import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { Client, Pool } from "pg";
import request from "supertest";
import { createDatabase } from "./db";
import { createApp } from "./app";
import { ArticleEntity, UserEntity } from "./entities";

test("PostgreSQL integration: authentication, session, CSRF, RBAC, CRUD and comments", async () => {
  const base = new URL(process.env.DATABASE_URL!);
  const database = "fieldnotes_test_" + randomBytes(6).toString("hex");
  const adminUrl = new URL(base);
  adminUrl.pathname = "/postgres";
  const controller = new Client({ connectionString: adminUrl.toString() });
  await controller.connect();
  await controller.query(`CREATE DATABASE "${database}"`);
  base.pathname = "/" + database;
  const db = await createDatabase(base.toString()).initialize();
  await db.runMigrations();
  await db.query(readFileSync("server/article-author.sql", "utf8"));
  const origin = "http://localhost:3000";
  const secret = randomBytes(48).toString("hex");
  const codes = new Map<string, string>();
  const mailer = async (email: string, code: string) => { codes.set(email, code); };
  let service = createApp(db, {
    mailer,
    secret,
    origin,
    pool: new Pool({ connectionString: base.toString() }),
  });
  try {
    const anonymous = request.agent(service.app);
    let r = await anonymous.get("/api/auth/session").expect(200);
    const csrf = r.body.csrf;
    assert.equal(r.body.sessionState, "new");
    assert.equal((await anonymous.get("/api/auth/session")).body.sessionState, "resumed");
    const missing = await request(service.app).get("/api/auth/session").expect(200);
    assert.equal(missing.body.sessionState, "new");
    assert.notEqual(missing.body.csrf, csrf);
    assert.match(r.headers["set-cookie"][0], /HttpOnly/);
    assert.match(r.headers["set-cookie"][0], /SameSite=Lax/);
    const payload = {
      title: "测试文章",
      slug: "integration-post",
      category: "测试",
      excerpt: "摘要",
      content: "## Markdown\n\n**hello**",
    };
    await anonymous
      .post("/api/articles")
      .set("Origin", origin)
      .set("X-CSRF-Token", csrf)
      .send(payload)
      .expect(401);
    await anonymous
      .post("/api/auth/register")
      .set("Origin", origin)
      .send({})
      .expect(403);
    await anonymous
      .post("/api/auth/register")
      .set("Origin", "https://evil.example")
      .set("X-CSRF-Token", csrf)
      .send({})
      .expect(403);
    await anonymous
      .post("/api/auth/register")
      .set("Origin", origin)
      .set("X-CSRF-Token", csrf)
      .send({
        email: "bad@example.com",
        username: "bad",
        password: "Testing-password-123",
        role: "admin",
      })
      .expect(400);
    const user = request.agent(service.app);
    r = await user.get("/api/auth/session");
    const before = r.headers["set-cookie"][0].split(";")[0];
    const init = r.body.csrf;
    await user.post("/api/auth/register/code")
      .set("Origin", origin).set("X-CSRF-Token", init)
      .send({ email: "reader@example.com" }).expect(200);
    r = await user
      .post("/api/auth/register")
      .set("Origin", origin)
      .set("X-CSRF-Token", init)
      .send({
        email: "reader@example.com",
        username: "读者",
        password: "Testing-password-123",
        confirmPassword: "Testing-password-123",
        verificationCode: codes.get("reader@example.com"),
      })
      .expect(201);
    let token = r.body.csrf;
    assert.equal(r.body.user.role, "user");
    assert.notEqual(before, r.headers["set-cookie"][0].split(";")[0]);
    assert.equal(r.body.user.passwordHash, undefined);
    await user
      .post("/api/articles")
      .set("Origin", origin)
      .set("X-CSRF-Token", token)
      .send(payload)
      .expect(403);
    await db
      .getRepository(UserEntity)
      .update({ email: "reader@example.com" }, { role: "admin" });
    r = await user
      .post("/api/articles")
      .set("Origin", origin)
      .set("X-CSRF-Token", token)
      .send(payload)
      .expect(201);
    const article = r.body;
    assert.ok(article.id);
    await user
      .post("/api/articles")
      .set("Origin", origin)
      .set("X-CSRF-Token", token)
      .send(payload)
      .expect(409);
    r = await anonymous.get("/api/articles?q=Markdown").expect(200);
    assert.equal(r.body.total, 1);
    assert.equal(r.body.items[0].content, undefined);
    await user
      .put("/api/articles/" + article.id)
      .set("Origin", origin)
      .set("X-CSRF-Token", token)
      .send({ ...payload, title: "已修改", version: 1 })
      .expect(200);
    await user
      .put("/api/articles/" + article.id)
      .set("Origin", origin)
      .set("X-CSRF-Token", token)
      .send({ ...payload, version: 1 })
      .expect(409);
    const other = request.agent(service.app);
    const otherCsrf = (await other.get("/api/auth/session")).body.csrf;
    await other.post("/api/auth/register/code")
      .set("Origin", origin).set("X-CSRF-Token", otherCsrf)
      .send({ email: "other@example.com" }).expect(200);
    r = await other
      .post("/api/auth/register")
      .set("Origin", origin)
      .set("X-CSRF-Token", otherCsrf)
      .send({
        email: "other@example.com",
        username: "另一位读者",
        password: "Testing-password-456",
        confirmPassword: "Testing-password-456",
        verificationCode: codes.get("other@example.com"),
      })
      .expect(201);
    const otherToken = r.body.csrf;
    await other
      .put("/api/articles/" + article.id)
      .set("Origin", origin)
      .set("X-CSRF-Token", otherToken)
      .send({ ...payload, version: 2 })
      .expect(403);
    await other
      .delete("/api/articles/" + article.id)
      .set("Origin", origin)
      .set("X-CSRF-Token", otherToken)
      .expect(403);
    r = await user
      .post(`/api/articles/${article.id}/comments`)
      .set("Origin", origin)
      .set("X-CSRF-Token", token)
      .send({ content: "管理员留言" })
      .expect(201);
    const commentId = r.body.id;
    await other
      .delete("/api/comments/" + commentId)
      .set("Origin", origin)
      .set("X-CSRF-Token", otherToken)
      .expect(403);
    r = await other
      .post(`/api/articles/${article.id}/comments`)
      .set("Origin", origin)
      .set("X-CSRF-Token", otherToken)
      .send({ content: "普通用户留言" })
      .expect(201);
    await other
      .delete("/api/comments/" + r.body.id)
      .set("Origin", origin)
      .set("X-CSRF-Token", otherToken)
      .expect(204);
    // 保留前面普通用户的拒绝断言，再验证两名管理员之间的边界。
    const mine = "/api/articles?mine=1";
    const articles = db.getRepository(ArticleEntity);
    const readRow = (id: string) => articles.findOneOrFail({
      where: { id }, select: { authorId: true, title: true, version: true },
    });
    const users = db.getRepository(UserEntity);
    const owner = await users.findOneByOrFail({ email: "reader@example.com" });
    const second = await users.findOneByOrFail({ email: "other@example.com" });
    const target = "/api/articles/" + article.slug + "?mine=1";
    const write = "/api/articles/" + article.id;
    await anonymous.get(mine).expect(401);
    await other.get(target).expect(403);
    await users.update({ id: second.id }, { role: "admin" });
    const headersA = { Origin: origin, "X-CSRF-Token": token };
    const headersB = { Origin: origin, "X-CSRF-Token": otherToken };
    const check = await user.get(target).expect(200);
    assert.equal(check.body.version, 2);
    assert.equal(check.body.content, payload.content);
    assert.equal((await readRow(article.id)).authorId, owner.id);
    const secondPost = { ...payload, slug: "second-post", category: "其他", content: "唯一词春雪" };
    await other.post("/api/articles").set(headersB)
      .send({ ...secondPost, authorId: owner.id }).expect(400);
    const created = await other.post("/api/articles").set(headersB)
      .send(secondPost).expect(201);
    assert.equal((await readRow(created.body.id)).authorId, second.id);
    await other.get("/api/articles/second-post?mine=1").expect(200);
    await other.get(target).expect(404);
    assert.equal(created.body.authorId, undefined);
    assert.equal(check.body.authorId, undefined);
    await other.get("/api/articles?mine=2").expect(400);
    await other.put(write).set(headersB)
      .send({ ...payload, title: "不应写入", version: 2 }).expect(404);
    await other.delete(write).set(headersB).expect(404);
    await user.put(write).set(headersA)
      .send({ ...payload, authorId: second.id, version: 2 }).expect(400);
    const saved = await readRow(article.id);
    assert.equal(saved.title, "已修改");
    assert.equal(saved.version, 2);
    assert.equal(saved.authorId, owner.id);
    assert.equal((await anonymous.get(write + "/comments")).body.total, 1);
    const publicPost = await anonymous.get("/api/articles/second-post").expect(200);
    assert.equal(publicPost.body.authorId, undefined);
    assert.equal((await user.get(mine).query({ q: "唯一词春雪" })).body.total, 0);
    assert.equal((await other.get(mine).query({ q: "唯一词春雪" })).body.total, 1);
    assert.equal((await user.get(mine).query({ category: "其他" })).body.total, 0);
    assert.deepEqual((await user.get("/api/categories?mine=1")).body,
      [{ name: payload.category, count: 1 }]);
    await articles.save({ ...payload, slug: "legacy", authorId: null });
    await anonymous.get("/api/articles/legacy").expect(200);
    await user.get("/api/articles/legacy?mine=1").expect(404);
    await other.get("/api/articles/legacy?mine=1").expect(404);
    const firstPage = await user.get(mine).expect(200);
    assert.equal(firstPage.body.total, 1);
    assert.equal(firstPage.body.items[0].id, article.id);
    assert.equal(firstPage.body.items[0].content, undefined);
    for (let i = 0; i < 10; i++)
      await articles.save({ ...payload, slug: "extra-" + i, authorId: owner.id });
    const page2 = await user.get(mine + "&page=2").expect(200);
    assert.equal(page2.body.total, 11);
    assert.equal(page2.body.items.length, 1);
    assert.equal((await other.get(mine)).body.total, 1);
    assert.equal((await anonymous.get("/api/articles")).body.total, 13);
    await other.delete("/api/articles/" + created.body.id).set(headersB).expect(204);
    await other.get("/api/articles/second-post?mine=1").expect(404);

    r = await user.get("/api/auth/session");
    const savedCookie = r.headers["set-cookie"][0].split(";")[0];
    await service.close();
    const lanOrigin = "http://192.168.1.20:3000";
    service = createApp(db, {
      secret,
      origin: `${origin}, ${lanOrigin}/`,
      pool: new Pool({ connectionString: base.toString() }),
    });
    r = await request(service.app)
      .get("/api/auth/session")
      .set("Cookie", savedCookie)
      .expect(200);
    assert.equal(r.body.user.email, "reader@example.com");
    token = r.body.csrf;
    await request(service.app)
      .delete("/api/articles/" + article.id)
      .set("Cookie", savedCookie)
      .set("Origin", origin)
      .set("X-CSRF-Token", token)
      .expect(204);
    assert.equal(
      (await request(service.app).get(`/api/articles/${article.id}/comments`))
        .body.total,
      0,
    );
    await request(service.app)
      .get("/api/articles/integration-post")
      .expect(404);
    await request(service.app)
      .post("/api/auth/logout")
      .set("Cookie", savedCookie)
      .set("Origin", "http://192.168.1.20:3001")
      .set("X-CSRF-Token", token)
      .expect(403);
    await request(service.app)
      .post("/api/auth/logout")
      .set("Cookie", savedCookie)
      .set("Origin", lanOrigin)
      .expect(403);
    await request(service.app)
      .post("/api/auth/logout")
      .set("Cookie", savedCookie)
      .set("Origin", lanOrigin)
      .set("X-CSRF-Token", token)
      .expect("Set-Cookie", /dimo\.sid=;/)
      .expect(204);
    assert.equal(
      (
        await request(service.app)
          .get("/api/auth/session")
          .set("Cookie", savedCookie)
      ).body.user,
      null,
    );
    const login = request.agent(service.app);
    const expired = await request(service.app).get("/api/auth/session").set("Cookie", savedCookie);
    assert.equal(expired.body.sessionState, "unrecognized");
    const loginCsrf = (await login.get("/api/auth/session")).body.csrf;
    await login
      .post("/api/auth/login")
      .set("Origin", origin)
      .set("X-CSRF-Token", loginCsrf)
      .send({ email: "reader@example.com", password: "wrong-password" })
      .expect(401);
    await login
      .post("/api/auth/login")
      .set("Origin", origin)
      .set("X-CSRF-Token", loginCsrf)
      .send({ email: "reader@example.com", password: "Testing-password-123" })
      .expect(200);

    // 同浏览器的另一个登录页仍保留上次的匿名令牌。
    const active = await login.get("/api/auth/session").expect(200);
    await login.post("/api/auth/logout")
      .set("Origin", lanOrigin).set("X-CSRF-Token", active.body.csrf).expect(204);
    const signIn = (token: string) => login.post("/api/auth/login")
      .set("Origin", lanOrigin).set("X-CSRF-Token", token)
      .send({ email: "reader@example.com", password: "Testing-password-123" });
    await signIn(loginCsrf).expect(403);
    const guest = await login.get("/api/auth/session").expect(200);
    const confirmed = await login.get("/api/auth/session").expect(200);
    assert.equal(guest.body.csrf, confirmed.body.csrf);
    await signIn(confirmed.body.csrf).expect(200);
    assert.equal((await login.get("/api/auth/session")).body.user.email, "reader@example.com");
    await service.close();
    service = createApp(db, {
      secret, origin, production: true,
      pool: new Pool({ connectionString: base.toString() }),
    });
    const http = await request(service.app).get("/api/auth/session").expect(200);
    assert.equal(http.body.sessionState, "https-required");
    assert.equal(http.headers["set-cookie"], undefined);
    const https = await request(service.app).get("/api/auth/session")
      .set("X-Forwarded-Proto", "https").expect(200);
    assert.equal(https.body.sessionState, "new");
    assert.match(https.headers["set-cookie"][0], /; Secure/);
  } finally {
    await service.close();
    await db.destroy();
    await controller.query(`DROP DATABASE "${database}"`);
    await controller.end();
  }
});
