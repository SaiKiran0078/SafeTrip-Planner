/**
 * Initial schema. Written with portable Knex types so it runs on
 * PostgreSQL (production) and SQLite (tests).
 * Money is stored as integers in minor units (paise/cents) to avoid float bugs.
 */
export async function up(knex) {
  await knex.schema.createTable("users", (t) => {
    t.increments("id");
    t.string("name", 100).notNullable();
    t.string("email", 255).notNullable().unique();
    t.string("password_hash", 255).notNullable();
    t.timestamp("created_at").defaultTo(knex.fn.now());
  });

  await knex.schema.createTable("trips", (t) => {
    t.increments("id");
    t.string("title", 150).notNullable();
    t.string("destination", 150).notNullable();
    t.float("dest_lat");
    t.float("dest_lng");
    t.date("start_date").notNullable();
    t.date("end_date").notNullable();
    t.string("currency", 3).notNullable().defaultTo("INR");
    t.bigInteger("budget_minor").notNullable().defaultTo(0);
    t.string("invite_code", 12).notNullable().unique();
    t.integer("owner_id").notNullable().references("id").inTable("users").onDelete("CASCADE");
    t.timestamp("created_at").defaultTo(knex.fn.now());
  });

  await knex.schema.createTable("trip_members", (t) => {
    t.increments("id");
    t.integer("trip_id").notNullable().references("id").inTable("trips").onDelete("CASCADE");
    t.integer("user_id").notNullable().references("id").inTable("users").onDelete("CASCADE");
    t.string("role", 10).notNullable().defaultTo("member"); // owner | member
    t.unique(["trip_id", "user_id"]);
  });

  await knex.schema.createTable("itinerary_items", (t) => {
    t.increments("id");
    t.integer("trip_id").notNullable().references("id").inTable("trips").onDelete("CASCADE");
    t.date("day").notNullable();
    t.string("title", 150).notNullable();
    t.text("notes");
    t.string("start_time", 5); // HH:MM
    t.float("lat");
    t.float("lng");
    t.integer("position").notNullable().defaultTo(0);
    t.index(["trip_id", "day"]);
  });

  await knex.schema.createTable("expenses", (t) => {
    t.increments("id");
    t.integer("trip_id").notNullable().references("id").inTable("trips").onDelete("CASCADE");
    t.integer("paid_by").notNullable().references("id").inTable("users");
    t.string("description", 200).notNullable();
    t.string("category", 30).notNullable().defaultTo("other");
    t.bigInteger("amount_minor").notNullable();
    t.date("spent_on").notNullable();
    t.index(["trip_id"]);
  });

  await knex.schema.createTable("expense_splits", (t) => {
    t.increments("id");
    t.integer("expense_id").notNullable().references("id").inTable("expenses").onDelete("CASCADE");
    t.integer("user_id").notNullable().references("id").inTable("users");
    t.bigInteger("share_minor").notNullable();
  });

  await knex.schema.createTable("packing_items", (t) => {
    t.increments("id");
    t.integer("trip_id").notNullable().references("id").inTable("trips").onDelete("CASCADE");
    t.string("label", 150).notNullable();
    t.string("category", 30).notNullable().defaultTo("general");
    t.boolean("checked").notNullable().defaultTo(false);
    t.index(["trip_id"]);
  });

  await knex.schema.createTable("documents", (t) => {
    t.increments("id");
    t.integer("trip_id").notNullable().references("id").inTable("trips").onDelete("CASCADE");
    t.integer("uploaded_by").notNullable().references("id").inTable("users");
    t.string("original_name", 255).notNullable();
    t.string("stored_name", 255).notNullable();
    t.string("mime_type", 100).notNullable();
    t.integer("size_bytes").notNullable();
    t.timestamp("created_at").defaultTo(knex.fn.now());
    t.index(["trip_id"]);
  });
}

export async function down(knex) {
  for (const table of [
    "documents",
    "packing_items",
    "expense_splits",
    "expenses",
    "itinerary_items",
    "trip_members",
    "trips",
    "users",
  ]) {
    await knex.schema.dropTableIfExists(table);
  }
}
