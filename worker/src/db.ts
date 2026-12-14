import pg from "pg";
import { config } from "./config.js";

export const pool = new pg.Pool({ connectionString: config.databaseUrl });
pool.on("error", (err) => console.error("Idle Postgres client error:", err.message));

export const toVector = (v: number[]) => `[${v.join(",")}]`;
