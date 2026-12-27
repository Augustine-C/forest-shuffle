import { test as base } from '@playwright/test';
import { once } from 'node:events';
import { createRequire } from 'node:module';

// Load the same CommonJS build used by npm start. No changes to the live database or ports.
const { createForestShuffleServer }: typeof import('../../server/src/server') =
  createRequire(import.meta.url)('../../server/dist/server/src/server.js');

export const test = base.extend<{ server: ReturnType<typeof createForestShuffleServer> }>({
  // eslint-disable-next-line no-empty-pattern -- Playwright requires destructuring even with no dependencies.
  server: async ({}, provide) => {
    const server = createForestShuffleServer(':memory:');
    try {
      server.httpServer.listen(0, '127.0.0.1');
      await once(server.httpServer, 'listening');
      await provide(server);
    } finally {
      await server.close();
    }
  },
  baseURL: async ({ server }, provide) => {
    const address = server.httpServer.address();
    if (!address || typeof address === 'string') throw new Error('Missing loopback address');
    await provide('http://127.0.0.1:' + address.port);
  },
});

export { expect } from '@playwright/test';
