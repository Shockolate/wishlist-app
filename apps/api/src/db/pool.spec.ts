import { once } from 'node:events';
import { createServer, type AddressInfo, type Server, type Socket } from 'node:net';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { FakeErrorReporter } from '../testing/fakes.js';
import { createPool } from './pool.js';

describe('createPool', () => {
  it('reports an idle client error as a warning instead of crashing', async () => {
    const reporter = new FakeErrorReporter();
    const pool = createPool('postgres://nobody@127.0.0.1:1/none', reporter);
    pool.emit('error', new Error('Connection terminated unexpectedly'));
    expect(reporter.warnings).toEqual([
      { message: 'idle client error: Connection terminated unexpectedly' },
    ]);
    await pool.end();
  });

  describe('against a database that never answers', () => {
    const sockets: Socket[] = [];
    let server: Server | undefined;

    afterEach(() => {
      vi.useRealTimers();
      for (const socket of sockets.splice(0)) socket.destroy();
      server?.close();
    });

    it('waits out a slow Neon start, then gives up at 20 seconds', async () => {
      server = createServer((socket) => sockets.push(socket)).listen(0, '127.0.0.1');
      await once(server, 'listening');
      const { port } = server.address() as AddressInfo;
      vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
      const pool = createPool(`postgres://nobody@127.0.0.1:${port}/none`);
      let failure: Error | undefined;
      const attempt = pool.connect().catch((err: Error) => {
        failure = err;
      });

      // The slowest start seen in production took 10.6 s.
      await vi.advanceTimersByTimeAsync(19_999);
      expect(failure).toBeUndefined();

      await vi.advanceTimersByTimeAsync(1);
      await attempt;
      expect(failure?.message).toBe('Connection terminated due to connection timeout');
      await pool.end();
    });
  });
});
