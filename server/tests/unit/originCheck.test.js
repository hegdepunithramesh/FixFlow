const { createOriginCheck } = require('../../src/middleware/originCheck');

const allowed = ['http://localhost:5173'];
const check = createOriginCheck(allowed);

function fakeRequest(method, headers = {}) {
  const lower = Object.fromEntries(
    Object.entries(headers).map(([key, value]) => [key.toLowerCase(), value]),
  );
  return { method, get: (name) => lower[name.toLowerCase()] };
}

describe('createOriginCheck', () => {
  it('allows an exact Origin on a mutation', () => {
    const next = jest.fn();
    check(fakeRequest('POST', { Origin: 'http://localhost:5173' }), {}, next);
    expect(next).toHaveBeenCalledWith();
  });

  it('falls back to Referer when Origin is absent', () => {
    const next = jest.fn();
    check(fakeRequest('POST', { Referer: 'http://localhost:5173/issues/1' }), {}, next);
    expect(next).toHaveBeenCalledWith();
  });

  it('prefers Origin over Referer', () => {
    const next = jest.fn();
    check(
      fakeRequest('POST', {
        Origin: 'https://evil.example',
        Referer: 'http://localhost:5173/issues/1',
      }),
      {},
      next,
    );
    expect(next.mock.calls[0][0]).toMatchObject({ status: 403, code: 'FORBIDDEN' });
  });

  it('rejects when neither header is present', () => {
    const next = jest.fn();
    check(fakeRequest('POST'), {}, next);
    expect(next.mock.calls[0][0]).toMatchObject({ status: 403, code: 'FORBIDDEN' });
  });

  it('rejects a malformed Referer', () => {
    const next = jest.fn();
    check(fakeRequest('POST', { Referer: 'not-a-url' }), {}, next);
    expect(next.mock.calls[0][0]).toMatchObject({ status: 403, code: 'FORBIDDEN' });
  });

  it('bypasses safe methods', () => {
    const next = jest.fn();
    check(fakeRequest('GET'), {}, next);
    expect(next).toHaveBeenCalledWith();
  });
});
