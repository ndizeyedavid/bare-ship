require("reflect-metadata");
const { Controller, Get, Module } = require("@nestjs/common");
const { NestFactory } = require("@nestjs/core");
const { FastifyAdapter } = require("@nestjs/platform-fastify");

class HelloController {
  hello() {
    return { hello: "bare-ship" };
  }
}

// decorators, hand-rolled, because this fixture refuses to own a compiler
const helloHandler = Object.getOwnPropertyDescriptor(HelloController.prototype, "hello");
Get()(HelloController.prototype, "hello", helloHandler);
Controller()(HelloController);

class AppModule {}
Module({ controllers: [HelloController] })(AppModule);

async function main() {
  const app = await NestFactory.create(AppModule, new FastifyAdapter(), { logger: false });
  await app.listen(Number(process.env.PORT ?? 3000), "127.0.0.1");
}

main();
