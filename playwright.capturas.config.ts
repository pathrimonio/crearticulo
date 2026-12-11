import { defineConfig } from '@playwright/test';
import base from './playwright.config.ts';

/** Toma las capturas de pantalla para el portal (npm run capturas). */
export default defineConfig({
  ...base,
  testDir: 'tests/capturas',
  retries: 0,
  reporter: 'list',
});
