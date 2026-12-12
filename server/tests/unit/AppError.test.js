const { AppError } = require('../../src/utils/AppError');

describe('AppError', () => {
  it('carries status, code, message and details', () => {
    const error = new AppError(409, 'CONFLICT', 'Stale version', { currentVersion: 7 });

    expect(error).toBeInstanceOf(Error);
    expect(error).toMatchObject({
      status: 409,
      code: 'CONFLICT',
      message: 'Stale version',
      details: { currentVersion: 7 },
      isOperational: true,
    });
  });
});
