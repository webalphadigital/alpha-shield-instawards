import { buildApp } from "./app.js";

const { app, config } = await buildApp();

try {
  await app.listen({ port: config.PORT, host: "0.0.0.0" });
  app.log.info(`Alpha Shield backend listening on port ${config.PORT}`);
} catch (error) {
  app.log.error(error, "Failed to start server");
  process.exit(1);
}
