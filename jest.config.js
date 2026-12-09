/** @type {import('jest').Config} */
const base = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  transform: { '^.+\\.ts$': ['ts-jest', { diagnostics: { ignoreCodes: [151002] } }] },
};

module.exports = {
  projects: [
    {
      ...base,
      displayName: 'unit',
      testMatch: ['<rootDir>/tests/unit/**/*.test.ts'],
    },
    {
      ...base,
      displayName: 'consumer-contract',
      testMatch: ['<rootDir>/tests/contract/consumer/**/*.pact.test.ts'],
      testTimeout: 30000,
    },
    {
      ...base,
      displayName: 'provider-contract',
      testMatch: ['<rootDir>/tests/contract/provider/**/*.verify.test.ts'],
      testTimeout: 60000,
    },
    {
      ...base,
      displayName: 'openapi',
      testMatch: ['<rootDir>/tests/openapi/**/*.test.ts'],
    },
  ],
};
