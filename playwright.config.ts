export default {
  testDir: "e2e",
  timeout: process.env.CI ? 120000 : 90000,
  retries: process.env.CI ? 1 : 0,
};
