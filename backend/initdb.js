import dotenv from "dotenv";
import fs from "fs";
import pg from 'pg';
const { Pool } = pg;

dotenv.config();

const { DATABASE_URL, PGHOST, PGDATABASE, PGUSER, PGPASSWORD, PGPORT = 5432 } = process.env;

const pool = new Pool(
  DATABASE_URL
    ? { 
        connectionString: DATABASE_URL, 
        ssl: { require: true } 
      }
    : {
        host: PGHOST || "ep-ancient-dream-abbsot9k-pooler.eu-west-2.aws.neon.tech",
        database: PGDATABASE || "neondb",
        user: PGUSER || "neondb_owner",
        password: PGPASSWORD || "npg_jAS3aITLC5DX",
        port: Number(PGPORT),
        ssl: { require: true },
      }
);


async function initDb() {
  const client = await pool.connect();
  try {
    // Begin transaction
    await client.query('BEGIN');
    
    // Read and split SQL commands (supports CREATE TABLE, INDEX, ALTER, etc.)
    const dbInitCommands = fs
      .readFileSync(`./db.sql`, "utf-8")
      .toString()
      .split(';')
      .map((statement) => statement.trim())
      .filter(Boolean);

    // Execute each command
    for (let cmd of dbInitCommands) {
      console.dir({ "backend:db:init:command": cmd });
      await client.query(cmd);
    }

    // Commit transaction
    await client.query('COMMIT');
    console.log('Database initialization completed successfully');
  } catch (e) {
    // Rollback on error
    await client.query('ROLLBACK');
    console.error('Database initialization failed:', e);
    throw e;
  } finally {
    // Release client back to pool
    client.release();
    // Close the pool so the process can exit. Without this the pg connection
    // pool keeps the Node event loop alive and `node initdb.js` never exits,
    // which makes startup/health gates time out (BACKEND_RESTART:TIMEOUT).
    await pool.end();
  }
}

// Execute initialization. Exit non-zero on failure so callers can detect it,
// and let the process exit cleanly (pool is closed in the finally above).
initDb()
  .then(() => {
    process.exit(0);
  })
  .catch((e) => {
    console.error(e);
    process.exit(1);
  });
