/**
 * v2: trip preferences (origin, travellers, style, country), richer itinerary stops,
 * a shared "saved ideas" shortlist and a bookings log. Portable across PostgreSQL and SQLite.
 */
export async function up(knex) {
  await knex.schema.alterTable("trips", (t) => {
    t.string("origin", 150);
    t.float("origin_lat");
    t.float("origin_lng");
    t.integer("travellers").notNullable().defaultTo(1);
    t.string("travel_style", 12);
    t.string("country_code", 2);
    t.string("interests", 255);
  });

  await knex.schema.alterTable("itinerary_items", (t) => {
    t.string("category", 30);
    t.bigInteger("cost_minor");
    t.string("address", 255);
    t.string("place_ref", 100);
    t.integer("duration_min");
  });

  await knex.schema.createTable("saved_places", (t) => {
    t.increments("id");
    t.integer("trip_id").notNullable().references("id").inTable("trips").onDelete("CASCADE");
    t.integer("added_by").notNullable().references("id").inTable("users");
    t.string("name", 150).notNullable();
    t.string("category", 30);
    t.float("lat");
    t.float("lng");
    t.string("address", 255);
    t.string("place_ref", 100);
    t.bigInteger("cost_minor");
    t.integer("duration_min");
    t.text("note");
    t.timestamp("created_at").defaultTo(knex.fn.now());
    t.index(["trip_id"]);
  });

  await knex.schema.createTable("bookings", (t) => {
    t.increments("id");
    t.integer("trip_id").notNullable().references("id").inTable("trips").onDelete("CASCADE");
    t.integer("created_by").notNullable().references("id").inTable("users");
    t.string("kind", 20).notNullable().defaultTo("other"); // flight | train | bus | stay | activity | other
    t.string("title", 150).notNullable();
    t.string("provider", 100);
    t.string("reference", 60);
    t.string("from_place", 100);
    t.string("to_place", 100);
    t.date("start_date");
    t.string("start_time", 5);
    t.date("end_date");
    t.bigInteger("amount_minor");
    t.text("notes");
    t.timestamp("created_at").defaultTo(knex.fn.now());
    t.index(["trip_id"]);
  });
}

export async function down(knex) {
  await knex.schema.dropTableIfExists("bookings");
  await knex.schema.dropTableIfExists("saved_places");
  await knex.schema.alterTable("itinerary_items", (t) => {
    t.dropColumns("category", "cost_minor", "address", "place_ref", "duration_min");
  });
  await knex.schema.alterTable("trips", (t) => {
    t.dropColumns("origin", "origin_lat", "origin_lng", "travellers", "travel_style", "country_code", "interests");
  });
}
