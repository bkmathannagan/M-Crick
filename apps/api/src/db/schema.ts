import {
  boolean,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import type { InningsSetup, MatchRules } from "@m-crick/cricket-engine";

export const users = pgTable("users", {
  id: uuid("id").defaultRandom().primaryKey(),
  phone: text("phone").notNull().unique(),
  name: text("name").notNull(),
  city: text("city"),
  battingStyle: text("batting_style"),
  bowlingStyle: text("bowling_style"),
  /**
   * True when a player was added to a team by phone before signing up.
   * Automatically flips to false when that phone number verifies OTP.
   */
  isShadow: boolean("is_shadow").notNull().default(false),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
});

export const teams = pgTable("teams", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  shortName: text("short_name").notNull(),
  city: text("city"),
  createdById: uuid("created_by_id").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const teamPlayers = pgTable(
  "team_players",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    role: text("role").notNull().default("PLAYER"), // CAPTAIN | VICE_CAPTAIN | WICKETKEEPER | PLAYER
    joinedAt: timestamp("joined_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [uniqueIndex("team_players_team_user_idx").on(table.teamId, table.userId)]
);

export const matches = pgTable(
  "matches",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    title: text("title"),
    groundName: text("ground_name"),
    teamAId: uuid("team_a_id")
      .notNull()
      .references(() => teams.id),
    teamBId: uuid("team_b_id")
      .notNull()
      .references(() => teams.id),
    tossWinnerId: uuid("toss_winner_id").references(() => teams.id),
    tossDecision: text("toss_decision"), // BAT | BOWL
    rulesJson: jsonb("rules_json").$type<MatchRules>().notNull(),
    inningsSetupJson: jsonb("innings_setup_json").$type<InningsSetup[]>().notNull().default([]),
    status: text("status").notNull().default("LIVE"), // NOT_STARTED | LIVE | COMPLETED
    scorerId: uuid("scorer_id").references(() => users.id),
    scorerLeaseToken: text("scorer_lease_token").notNull(),
    scorerLeaseExpiresAt: timestamp("scorer_lease_expires_at", { withTimezone: true }),
    createdById: uuid("created_by_id").references(() => users.id),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("matches_status_created_idx").on(table.status, table.createdAt)]
);

export const ballEvents = pgTable(
  "ball_events",
  {
    id: text("id").primaryKey(), // Client-generated UUID for offline idempotency
    matchId: uuid("match_id")
      .notNull()
      .references(() => matches.id, { onDelete: "cascade" }),
    inningsNumber: smallint("innings_number").notNull(),
    sequenceNo: integer("sequence_no").notNull(),
    strikerId: text("striker_id").notNull(),
    nonStrikerId: text("non_striker_id").notNull(),
    bowlerId: text("bowler_id").notNull(),
    runsOffBat: smallint("runs_off_bat").notNull().default(0),
    extraType: text("extra_type"), // WD | NB | B | LB | PEN
    extraRuns: smallint("extra_runs").notNull().default(0),
    isWicket: boolean("is_wicket").notNull().default(false),
    wicketType: text("wicket_type"),
    dismissedPlayerId: text("dismissed_player_id"),
    fielderId: text("fielder_id"),
    newBatterId: text("new_batter_id"),
    battersCrossed: boolean("batters_crossed").notNull().default(false),
    wagonAngle: real("wagon_angle"),
    wagonDistance: real("wagon_distance"),
    shotType: text("shot_type"),
    pitchX: real("pitch_x"),
    pitchY: real("pitch_y"),
    commentaryNote: text("commentary_note"),
    clientTs: timestamp("client_ts", { withTimezone: true }).notNull(),
    isDeleted: boolean("is_deleted").notNull().default(false),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("ball_events_match_inn_seq_idx").on(
      table.matchId,
      table.inningsNumber,
      table.sequenceNo
    ),
    index("ball_events_match_idx").on(table.matchId),
  ]
);

export const tournaments = pgTable("tournaments", {
  id: uuid("id").defaultRandom().primaryKey(),
  name: text("name").notNull(),
  city: text("city"),
  ballType: text("ball_type").notNull().default("tennis"),
  oversPerInnings: smallint("overs_per_innings").notNull().default(10),
  organizerId: uuid("organizer_id").references(() => users.id),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const tournamentTeams = pgTable(
  "tournament_teams",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tournamentId: uuid("tournament_id")
      .notNull()
      .references(() => tournaments.id, { onDelete: "cascade" }),
    teamId: uuid("team_id")
      .notNull()
      .references(() => teams.id, { onDelete: "cascade" }),
    groupName: text("group_name").notNull().default("Group A"),
  },
  (table) => [
    uniqueIndex("tournament_teams_unique_idx").on(table.tournamentId, table.teamId),
  ]
);

export const tournamentFixtures = pgTable(
  "tournament_fixtures",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    tournamentId: uuid("tournament_id")
      .notNull()
      .references(() => tournaments.id, { onDelete: "cascade" }),
    roundNumber: smallint("round_number").notNull(),
    matchNumber: smallint("match_number").notNull(),
    groupName: text("group_name").notNull().default("Group A"),
    teamAId: uuid("team_a_id")
      .notNull()
      .references(() => teams.id),
    teamBId: uuid("team_b_id")
      .notNull()
      .references(() => teams.id),
    matchId: uuid("match_id").references(() => matches.id),
    scheduledAt: timestamp("scheduled_at", { withTimezone: true }),
  },
  (table) => [index("tournament_fixtures_tourney_idx").on(table.tournamentId)]
);

/**
 * Verified Grounds Directory: enforces unique external place_id (Google Places / Mapbox)
 * so ground owners cannot create duplicate listings to escape bad ratings.
 */
export const grounds = pgTable(
  "grounds",
  {
    id: uuid("id").defaultRandom().primaryKey(),
    placeId: text("place_id").notNull().unique(),
    name: text("name").notNull(),
    city: text("city").notNull(),
    address: text("address"),
    latitude: real("latitude"),
    longitude: real("longitude"),
    pitchType: text("pitch_type").notNull().default("turf"), // turf | matting | cement | astroturf
    avgRating: real("avg_rating").notNull().default(0),
    ratingCount: integer("rating_count").notNull().default(0),
    verified: boolean("verified").notNull().default(true),
    createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
  },
  (table) => [index("grounds_city_idx").on(table.city)]
);

export const groundReviews = pgTable("ground_reviews", {
  id: uuid("id").defaultRandom().primaryKey(),
  groundId: uuid("ground_id")
    .notNull()
    .references(() => grounds.id, { onDelete: "cascade" }),
  userId: uuid("user_id").references(() => users.id),
  rating: smallint("rating").notNull(), // 1..5
  pitchQuality: smallint("pitch_quality").notNull(), // 1..5
  comment: text("comment"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});

export const matchFeeSplits = pgTable("match_fee_splits", {
  id: uuid("id").defaultRandom().primaryKey(),
  matchId: uuid("match_id").references(() => matches.id, { onDelete: "cascade" }),
  captainName: text("captain_name").notNull(),
  upiId: text("upi_id").notNull(),
  totalAmountInr: integer("total_amount_inr").notNull(),
  playerCount: smallint("player_count").notNull(),
  perPlayerInr: integer("per_player_inr").notNull(),
  note: text("note"),
  createdAt: timestamp("created_at", { withTimezone: true }).defaultNow().notNull(),
});
