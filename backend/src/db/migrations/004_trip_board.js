/** Shared trip board: group notes and quick polls. Portable across PostgreSQL and SQLite. */
export async function up(knex) {
  await knex.schema.createTable("trip_notes", (t) => {
    t.increments("id");
    t.integer("trip_id").notNullable().references("id").inTable("trips").onDelete("CASCADE");
    t.integer("author_id").notNullable().references("id").inTable("users");
    t.text("body").notNullable();
    t.boolean("pinned").notNullable().defaultTo(false);
    t.timestamp("created_at").defaultTo(knex.fn.now());
    t.index(["trip_id"]);
  });

  await knex.schema.createTable("trip_polls", (t) => {
    t.increments("id");
    t.integer("trip_id").notNullable().references("id").inTable("trips").onDelete("CASCADE");
    t.integer("created_by").notNullable().references("id").inTable("users");
    t.string("question", 200).notNullable();
    t.text("options").notNullable(); // JSON array of strings
    t.boolean("closed").notNullable().defaultTo(false);
    t.timestamp("created_at").defaultTo(knex.fn.now());
    t.index(["trip_id"]);
  });

  await knex.schema.createTable("trip_poll_votes", (t) => {
    t.increments("id");
    t.integer("poll_id").notNullable().references("id").inTable("trip_polls").onDelete("CASCADE");
    t.integer("user_id").notNullable().references("id").inTable("users").onDelete("CASCADE");
    t.integer("option_index").notNullable();
    t.unique(["poll_id", "user_id"]);
  });
}

export async function down(knex) {
  await knex.schema.dropTableIfExists("trip_poll_votes");
  await knex.schema.dropTableIfExists("trip_polls");
  await knex.schema.dropTableIfExists("trip_notes");
}
