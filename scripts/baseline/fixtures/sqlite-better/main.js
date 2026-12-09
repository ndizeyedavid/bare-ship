const Database = require("better-sqlite3");

const db = new Database("data.sqlite");
db.exec("create table if not exists deploys (id integer primary key, slug text not null, sha text not null, status text not null)");

const insert = db.prepare("insert into deploys (slug, sha, status) values (?, ?, ?)");
db.transaction(() => {
  for (let i = 0; i < 1000; i++) insert.run(`app-${i % 10}`, `sha${i}`, i % 7 === 0 ? "failed" : "live");
})();

const failed = db.prepare("select count(*) as total from deploys where status = ?").get("failed");
console.log(`ready ${failed.total}`);
setInterval(() => {}, 1 << 30);
