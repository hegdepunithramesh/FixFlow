const { EventEmitter } = require('node:events');

const { createReadiness } = require('../../src/config/readiness');

function makeTimers() {
  return {
    setTimeout: jest.fn(() => 'timer'),
    clearTimeout: jest.fn(),
  };
}

function makeLogger() {
  return { info: jest.fn(), warn: jest.fn(), error: jest.fn() };
}

function flush() {
  return new Promise((resolve) => setImmediate(resolve));
}

describe('application readiness state', () => {
  it('starts unready before MongoDB connects', () => {
    const readiness = createReadiness({
      logger: makeLogger(),
      ensureCriticalIndexes: jest.fn(),
      timers: makeTimers(),
    });

    expect(readiness.snapshot()).toMatchObject({
      dbConnected: false,
      indexesReady: false,
      ready: false,
    });
  });

  it('opens the gate only after index initialization succeeds', async () => {
    const ensureCriticalIndexes = jest.fn().mockResolvedValue([]);
    const readiness = createReadiness({
      logger: makeLogger(),
      ensureCriticalIndexes,
      timers: makeTimers(),
    });

    await readiness.markConnected();

    expect(ensureCriticalIndexes).toHaveBeenCalledTimes(1);
    expect(readiness.isReady()).toBe(true);
    expect(readiness.snapshot()).toMatchObject({
      dbConnected: true,
      indexesReady: true,
      ready: true,
      attempts: 0,
    });
  });

  it('stays unready and schedules a retry when index initialization fails', async () => {
    const timers = makeTimers();
    const readiness = createReadiness({
      logger: makeLogger(),
      ensureCriticalIndexes: jest.fn().mockRejectedValue(new Error('bad index')),
      timers,
    });

    await readiness.markConnected();

    expect(readiness.isReady()).toBe(false);
    expect(readiness.snapshot().indexesReady).toBe(false);
    expect(readiness.snapshot().attempts).toBe(1);
    expect(timers.setTimeout).toHaveBeenCalledTimes(1);
  });

  it('closes on disconnect and requires successful verification after reconnect', async () => {
    let shouldFail = false;
    const ensureCriticalIndexes = jest.fn(() => {
      if (shouldFail) return Promise.reject(new Error('bad index'));
      return Promise.resolve([]);
    });
    const timers = makeTimers();
    const connection = new EventEmitter();
    const readiness = createReadiness({
      logger: makeLogger(),
      ensureCriticalIndexes,
      timers,
    });
    const stop = readiness.listen(connection);

    connection.emit('connected');
    await flush();
    expect(readiness.isReady()).toBe(true);

    readiness.markDisconnected();
    expect(readiness.snapshot()).toMatchObject({
      dbConnected: false,
      indexesReady: false,
      ready: false,
    });

    shouldFail = true;
    connection.emit('connected');
    await flush();
    expect(readiness.snapshot().dbConnected).toBe(true);
    expect(readiness.isReady()).toBe(false);

    shouldFail = false;
    await readiness.refresh();
    expect(readiness.isReady()).toBe(true);

    stop();
  });

  it('does not run concurrent index initialization attempts', async () => {
    let resolveInitialization;
    const ensureCriticalIndexes = jest.fn(
      () =>
        new Promise((resolve) => {
          resolveInitialization = resolve;
        }),
    );
    const readiness = createReadiness({
      logger: makeLogger(),
      ensureCriticalIndexes,
      timers: makeTimers(),
    });

    const first = readiness.markConnected();
    const second = readiness.refresh();
    const third = readiness.refresh();

    expect(ensureCriticalIndexes).toHaveBeenCalledTimes(1);

    resolveInitialization([]);
    await Promise.all([first, second, third]);
    expect(readiness.isReady()).toBe(true);
  });

  it('does not reopen readiness when a stale initialization succeeds after disconnect', async () => {
    let resolveInitialization;
    const ensureCriticalIndexes = jest.fn(
      () =>
        new Promise((resolve) => {
          resolveInitialization = resolve;
        }),
    );
    const readiness = createReadiness({
      logger: makeLogger(),
      ensureCriticalIndexes,
      timers: makeTimers(),
    });

    const attempt = readiness.markConnected();
    readiness.markDisconnected();
    resolveInitialization([]);
    await attempt;

    expect(readiness.isReady()).toBe(false);
    expect(readiness.snapshot()).toMatchObject({
      dbConnected: false,
      indexesReady: false,
      ready: false,
    });
  });

  it('performs fresh verification after reconnect during an older in-flight attempt', async () => {
    let resolveOlder;
    let callCount = 0;
    const ensureCriticalIndexes = jest.fn(() => {
      callCount += 1;
      if (callCount === 1) {
        return new Promise((resolve) => {
          resolveOlder = resolve;
        });
      }
      return Promise.resolve([]);
    });
    const readiness = createReadiness({
      logger: makeLogger(),
      ensureCriticalIndexes,
      timers: makeTimers(),
    });

    const older = readiness.markConnected();
    const fresh = readiness.markConnected();
    await fresh;

    expect(ensureCriticalIndexes).toHaveBeenCalledTimes(2);
    expect(readiness.isReady()).toBe(true);

    resolveOlder([]);
    await older;
    expect(readiness.isReady()).toBe(true);
  });

  it('prevents a stale failure from changing retry state for a newer connection', async () => {
    let rejectOlder;
    let resolveFresh;
    let callCount = 0;
    const timers = makeTimers();
    const ensureCriticalIndexes = jest.fn(() => {
      callCount += 1;
      if (callCount === 1) {
        return new Promise((_resolve, reject) => {
          rejectOlder = reject;
        });
      }
      return new Promise((resolve) => {
        resolveFresh = resolve;
      });
    });
    const readiness = createReadiness({
      logger: makeLogger(),
      ensureCriticalIndexes,
      timers,
    });

    const older = readiness.markConnected();
    const fresh = readiness.markConnected();

    rejectOlder(new Error('old failure'));
    await older;

    expect(timers.setTimeout).not.toHaveBeenCalled();
    expect(readiness.snapshot().attempts).toBe(0);

    resolveFresh([]);
    await fresh;
    expect(readiness.isReady()).toBe(true);
  });

  it('stays closed when stop is called during in-flight initialization', async () => {
    let resolveInitialization;
    const ensureCriticalIndexes = jest.fn(
      () =>
        new Promise((resolve) => {
          resolveInitialization = resolve;
        }),
    );
    const readiness = createReadiness({
      logger: makeLogger(),
      ensureCriticalIndexes,
      timers: makeTimers(),
    });

    const attempt = readiness.markConnected();
    readiness.stop();
    resolveInitialization([]);
    await attempt;

    expect(readiness.isReady()).toBe(false);
    expect(readiness.snapshot()).toMatchObject({
      dbConnected: false,
      indexesReady: false,
      ready: false,
      lastError: 'Stopped',
    });
  });
});
