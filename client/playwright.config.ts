import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  outputDir: './node_modules/.tmp/playwright',
  forbidOnly: Boolean(process.env.CI),
  use: {
    browserName: 'chromium',
    // Exercise the card fallback consistently on runners without a GPU.
    launchOptions: { args: ['--disable-webgl'] },
    locale: 'en-US',
    reducedMotion: 'reduce',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'desktop', use: { viewport: { width: 1440, height: 900 } } },
    { name: 'phone', use: { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
});
