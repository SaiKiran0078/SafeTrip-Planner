import knex from "knex";
import pg from "pg";
import knexfile from "../../knexfile.js";
import { config } from "../config/index.js";

// Return SQL `date` columns as plain "YYYY-MM-DD" strings. By default node-postgres
// turns them into local-time Date objects, which can shift the day in some time zones.
pg.types.setTypeParser(1082, (value) => value);
// PostgreSQL int8 values default to strings; all stored monetary values are
// constrained to JavaScript's safe integer range by request validation.
pg.types.setTypeParser(20, (value) => Number(value));

const db = knex(knexfile[config.env] || knexfile.development);

export default db;
