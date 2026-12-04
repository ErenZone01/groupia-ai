import { defineConfig } from '@playwright/test';

/** Run only with the explicitly isolated Testcontainers backend described in docs/ux. */
export default defineConfig({
  testDir: './e2e-local-backend', workers: 1, fullyParallel: false, timeout: 90000,
  outputDir: './test-results-local-backend', reporter: [['list']],
  use: { baseURL: 'http://127.0.0.1:4202', browserName: 'chromium', trace: 'off' },
  webServer: [{
    command: 'pwsh -NoProfile -File ../Backend/tools/start-isolated-browser-backend.ps1',
    url: 'http://127.0.0.1:8082/actuator/health', reuseExistingServer: false, timeout: 240000,
  }, {
    command: 'npm start -- --host 127.0.0.1 --port 4202 --proxy-config proxy.local-backend.json',
    url: 'http://127.0.0.1:4202', reuseExistingServer: false, timeout: 180000,
  }],
});
