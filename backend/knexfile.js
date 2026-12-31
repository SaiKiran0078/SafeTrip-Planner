import "dotenv/config";

const migrations = { directory: "./src/db/migrations" };

export default {
  development: {
    client: "pg",
    connection: process.env.DATABASE_URL,
    migrations,
  },
  production: {
    client: "pg",
    connection: process.env.DATABASE_URL,
    migrations,
    pool: { min: 2, max: 10 },
  },
  // Tests run on an in-memory SQLite database so no external service is needed.
  test: {
    client: "better-sqlite3",
    connection: { filename: ":memory:" },
    useNullAsDefault: true,
    migrations,
    pool: { min: 1, max: 1 },
  },
};
