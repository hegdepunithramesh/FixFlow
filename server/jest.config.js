module.exports = {
  testEnvironment: 'node',
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.js'],
  clearMocks: true,
  testTimeout: 30000,
  collectCoverageFrom: ['src/**/*.js'],
};
