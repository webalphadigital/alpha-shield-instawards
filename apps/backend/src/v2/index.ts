import { buildV2App } from "./app.js";

const { app, config } = await buildV2App();

try {
  await app.listen({ port: config.PORT, host: "0.0.0.0" });
  app.log.info(`Alpha Shield v2 listening on port ${config.PORT}`);
} catch (error) {
  app.log.error(error, "Failed to start Alpha Shield v2");
  process.exit(1);
}
