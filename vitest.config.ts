import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const here = path.dirname(fileURLToPath(import.meta.url));

export default defineConfig({
  test: {
    include: ['web/src/**/*.test.ts', 'shared/**/*.test.ts', 'server/**/*.test.ts', 'mobile/src/**/*.test.ts'],
    environment: 'node',
  },
  resolve: {
    // The phone link is tested in Node: stub the two react-native APIs it uses.
    alias: {
      'react-native': path.join(here, 'mobile/src/__tests__/react-native.mock.ts'),
      // mobile/node_modules has React Native's older ws; tests use the server's.
      ws: path.join(here, 'node_modules/ws/wrapper.mjs'),
    },
  },
});
