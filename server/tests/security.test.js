const { isAllowedOrigin, configuredOrigins } = require('../src/middleware/security');

describe('browser origin security', () => {
  afterEach(() => { delete process.env.CLIENT_ORIGIN; });

  test('parses and trims comma-separated trusted origins', () => {
    process.env.CLIENT_ORIGIN = 'https://careflow.example, http://localhost:5173 ';
    expect(configuredOrigins()).toEqual(['https://careflow.example', 'http://localhost:5173']);
  });

  test('allows trusted origins and non-browser requests without Origin', () => {
    expect(isAllowedOrigin('https://careflow.example', ['https://careflow.example'])).toBe(true);
    expect(isAllowedOrigin(undefined, ['https://careflow.example'])).toBe(true);
  });

  test('rejects untrusted browser origins', () => {
    expect(isAllowedOrigin('https://attacker.example', ['https://careflow.example'])).toBe(false);
  });
});
