import { Logger } from '@nestjs/common';
import { attachDatabasePool } from '@vercel/functions';
import { Pool } from 'pg';
import { NOOP_REPORTER, type ErrorReporter } from '../observability/error-reporter.js';

const logger = new Logger('PgPool');

/**
 * One small pool per function instance. Fluid compute reuses instances across requests, so the
 * pool outlives a single invocation; attachDatabasePool closes idle clients before Vercel
 * suspends the instance.
 */
export function createPool(
  connectionString: string,
  reporter: ErrorReporter = NOOP_REPORTER,
): Pool {
  const pool = new Pool({
    connectionString,
    max: 5,
    idleTimeoutMillis: 5_000,
    // A suspended Neon compute usually starts in under a second, but one production start took
    // 10.6 s, so the wait is well clear of that.
    connectionTimeoutMillis: 20_000,
  });
  // Neon drops idle connections when its compute scales to zero. pg reports that as an 'error'
  // event on the pool, and an unhandled 'error' event would crash the process.
  pool.on('error', (err) => {
    logger.warn(`idle client error: ${err.message}`);
    reporter.captureWarning(`idle client error: ${err.message}`);
  });
  if (process.env.VERCEL) attachDatabasePool(pool);
  return pool;
}
