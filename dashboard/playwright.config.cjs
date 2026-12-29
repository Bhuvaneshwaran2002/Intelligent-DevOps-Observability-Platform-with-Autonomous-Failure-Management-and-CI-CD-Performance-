module.exports = {
  outputDir: 'test-results/' + process.env.SIGNAL_SUITE,
  testDir: process.env.SIGNAL_TEST_DIR || './tests',
  testMatch: process.env.SIGNAL_TEST_DIR ? '**/*.spec.cjs' : [],
  workers: 1,
  timeout: 90000,
  use: { channel: process.env.LAB_BROWSER || undefined, baseURL: 'http://127.0.0.1:4173' },
}
