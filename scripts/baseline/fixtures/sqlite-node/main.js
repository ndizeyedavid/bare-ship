const { DatabaseSync } = require("node:sqlite");

const db = new DatabaseSync("data.sqlite");
db.exec("create table if not exists deploys (id integer primary key, slug text not null, sha text not null, status text not null)");

const insert = db.prepare("insert into deploys (slug, sha, status) values (?, ?, ?)");
db.exec("begin");
for (let i = 0; i < 1000; i++) insert.run(`app-${i % 10}`, `sha${i}`, i % 7 === 0 ? "failed" : "live");
db.exec("commit");

const failed = db.prepare("select count(*) as total from deploys where status = ?").get("failed");
console.log(`ready ${failed.total}`);
setInterval(() => {}, 1 << 30);
