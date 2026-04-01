import { join } from "node:path";
import AutoLoad, { AutoloadPluginOptions } from "@fastify/autoload";
import { FastifyPluginAsync, FastifyServerOptions } from "fastify";
import { searchRoutes, candidateRoutes, startConsumers } from "./container";

export type AppOptions = FastifyServerOptions & Partial<AutoloadPluginOptions>;

const options: AppOptions = {};

const app: FastifyPluginAsync<AppOptions> = async (
  fastify,
  opts,
): Promise<void> => {
  // Load support plugins (sensible, etc.)
  void fastify.register(AutoLoad, {
    dir: join(__dirname, "plugins"),
    options: opts,
  });

  // Register domain routes via dependency injection (from container)
  void fastify.register(searchRoutes, { prefix: "/api" });
  void fastify.register(candidateRoutes, { prefix: "/api" });

  // Also autoload legacy scaffolded routes (root.ts health check etc.)
  void fastify.register(AutoLoad, {
    dir: join(__dirname, "routes"),
    options: opts,
    ignorePattern: /.*\.(spec|test)\.ts/,
  });

  // Start Kafka consumers after Fastify is ready
  fastify.addHook("onReady", async () => {
    if (process.env.DISABLE_CONSUMERS !== "true") {
      await startConsumers();
    }
  });
};

export default app;
export { app, options };
