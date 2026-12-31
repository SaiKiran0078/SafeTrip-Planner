import { createApp } from "./app.js";
import db from "./db/knex.js";
import { config } from "./config/index.js";

// Apply any pending migrations on boot so `docker compose up` just works.
await db.migrate.latest();

const app = createApp();

const server = app.listen(config.port, () => {
  console.log(`SafeTrip API listening on http://localhost:${config.port} (${config.env})`);
});

const shutdown = async () => {
  server.close();
  await db.destroy();
  process.exit(0);
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
