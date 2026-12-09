const fastify = require("fastify");

const app = fastify();

app.get("/", async () => ({ hello: "bare-ship" }));

app.listen({ port: Number(process.env.PORT ?? 3000), host: "127.0.0.1" });
