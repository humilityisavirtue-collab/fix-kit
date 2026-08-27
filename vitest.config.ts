import { defineConfig } from 'vitest/config';

// Standalone from vite.config.ts — the extension-assemble plugin only matters
// for `npm run build`, not for unit tests. Tests drive the DOM via a happy-dom
// Window they construct themselves, so the environment stays 'node'.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
});
