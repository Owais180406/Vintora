import { defineConfig } from 'drizzle-kit';
import { getDatabaseEnv } from '../lib/env.ts';

const dbEnv = getDatabaseEnv();

if (!dbEnv.host) throw new Error('SQL_HOST must be set (and not a placeholder) in environment variables.');
if (!dbEnv.dbName) throw new Error('SQL_DB_NAME must be set (and not a placeholder) in environment variables.');
if (!dbEnv.adminUser) throw new Error('SQL_ADMIN_USER must be set (and not a placeholder) in environment variables.');
if (!dbEnv.adminPassword) throw new Error('SQL_ADMIN_PASSWORD must be set (and not a placeholder) in environment variables.');

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials: {
    host: dbEnv.host,
    ...(dbEnv.port ? { port: dbEnv.port } : {}),
    user: dbEnv.adminUser,
    password: dbEnv.adminPassword,
    database: dbEnv.dbName,
    ssl: dbEnv.ssl,
  },
  verbose: true,
});
