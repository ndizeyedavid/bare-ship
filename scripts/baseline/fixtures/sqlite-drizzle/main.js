const Database = require("better-sqlite3");
const { count, eq } = require("drizzle-orm");
const { drizzle } = require("drizzle-orm/better-sqlite3");
const { integer, sqliteTable, text } = require("drizzle-orm/sqlite-core");

const deploys = sqliteTable("deploys", {
  id: integer("id").primaryKey(),
  slug: text("slug").notNull(),
  sha: text("sha").notNull(),
  status: text("status").notNull(),
});

const sqlite = new Database("data.sqlite");
sqlite.exec("create table if not exists deploys (id integer primary key, slug text not null, sha text not null, status text not null)");
const db = drizzle(sqlite);

db.transaction((tx) => {
  for (let i = 0; i < 1000; i++) {
    tx.insert(deploys).values({ slug: `app-${i % 10}`, sha: `sha${i}`, status: i % 7 === 0 ? "failed" : "live" }).run();
  }
});

const failed = db.select({ total: count() }).from(deploys).where(eq(deploys.status, "failed")).get();
console.log(`ready ${failed.total}`);
setInterval(() => {}, 1 << 30);
