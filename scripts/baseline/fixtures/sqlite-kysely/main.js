const Database = require("better-sqlite3");
const { Kysely, SqliteDialect } = require("kysely");

const sqlite = new Database("data.sqlite");
sqlite.exec("create table if not exists deploys (id integer primary key, slug text not null, sha text not null, status text not null)");
const db = new Kysely({ dialect: new SqliteDialect({ database: sqlite }) });

async function main() {
  await db.transaction().execute(async (tx) => {
    for (let i = 0; i < 1000; i++) {
      await tx.insertInto("deploys").values({ slug: `app-${i % 10}`, sha: `sha${i}`, status: i % 7 === 0 ? "failed" : "live" }).execute();
    }
  });
  const failed = await db
    .selectFrom("deploys")
    .select((eb) => eb.fn.countAll().as("total"))
    .where("status", "=", "failed")
    .executeTakeFirstOrThrow();
  console.log(`ready ${failed.total}`);
  setInterval(() => {}, 1 << 30);
}

main();
