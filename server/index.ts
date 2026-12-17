import { createDatabase } from "./db";
import { createApp } from "./app";
import { createRegistrationMailer } from "./mail";
async function main() {
  const db = await createDatabase().initialize();
  const { app, close } = createApp(db, {
    secret: process.env.SESSION_SECRET ?? "",
    origin: process.env.APP_ORIGIN ?? "http://localhost:3000",
    production: process.env.NODE_ENV === "production",
    mailer: createRegistrationMailer(),
  });
  const host = process.env.API_HOST || "127.0.0.1";
  const server = app.listen(
    Number(process.env.API_PORT ?? 4000),
    host,
    () =>
      console.log(
        "API ready: http://" + host + ":" + (process.env.API_PORT ?? 4000),
      ),
  );
  for (const signal of ["SIGINT", "SIGTERM"])
    process.once(signal, () =>
      server.close(async () => {
        await close();
        await db.destroy();
        process.exit(0);
      }),
    );
}
main().catch((e) => {
  console.error("API startup failed:", e.message);
  process.exit(1);
});
