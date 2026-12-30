import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema.ts';
import { getDatabaseEnv } from '../lib/env.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

export const createPool = () => {
  if (!global._postgresPool) {
    const dbEnv = getDatabaseEnv();

    global._postgresPool = new Pool({
      host: dbEnv.host || undefined,
      port: dbEnv.port,
      user: dbEnv.user || undefined,
      password: dbEnv.password || undefined,
      database: dbEnv.dbName || undefined,
      ssl: dbEnv.ssl,
      max: dbEnv.poolMax,
      connectionTimeoutMillis: dbEnv.connectTimeoutMs,
      idleTimeoutMillis: dbEnv.idleTimeoutMs,
      statement_timeout: dbEnv.statementTimeoutMs,
      query_timeout: dbEnv.statementTimeoutMs,
      keepAlive: true,
      keepAliveInitialDelayMillis: 10000,
    });

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err.message);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });

export async function probeDatabase(): Promise<{
  connected: boolean;
  latencyMs: number;
  pool: { total: number; idle: number; waiting: number };
}> {
  const startedAt = Date.now();
  try {
    await pool.query('SELECT 1');
    return {
      connected: true,
      latencyMs: Date.now() - startedAt,
      pool: {
        total: pool.totalCount,
        idle: pool.idleCount,
        waiting: pool.waitingCount,
      },
    };
  } catch {
    return {
      connected: false,
      latencyMs: Date.now() - startedAt,
      pool: {
        total: pool.totalCount,
        idle: pool.idleCount,
        waiting: pool.waitingCount,
      },
    };
  }
}

export async function closePool(): Promise<void> {
  if (global._postgresPool) {
    const active = global._postgresPool;
    global._postgresPool = undefined;
    await active.end();
  }
}
