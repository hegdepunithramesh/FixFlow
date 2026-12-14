const { createConnectionRetry } = require('../../src/config/database');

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

function fireTimer(timers, index) {
  timers.setTimeout.mock.calls[index][0]();
}

function delays(timers) {
  return timers.setTimeout.mock.calls.map((call) => call[1]);
}

describe('MongoDB connection retry', () => {
  it('uses the full default bounded backoff sequence', async () => {
    const timers = makeTimers();
    const connect = jest.fn().mockResolvedValue(false);
    const retry = createConnectionRetry({
      env: {},
      logger: makeLogger(),
      connect,
      timers,
      getState: () => 0,
    });

    retry.schedule();
    for (let index = 0; index < 5; index += 1) {
      fireTimer(timers, index);
      await flush();
    }

    expect(connect).toHaveBeenCalledTimes(5);
    expect(delays(timers)).toEqual([1000, 2000, 4000, 8000, 16000]);
    expect(timers.setTimeout).toHaveBeenCalledTimes(5);
    expect(retry.snapshot().paused).toBe(false);
    expect(retry.snapshot().stopped).toBe(false);
  });

  it('treats maxRetries as retries after the initial attempt', async () => {
    const timers = makeTimers();
    const connect = jest.fn().mockResolvedValue(false);
    const retry = createConnectionRetry({
      env: {},
      logger: makeLogger(),
      connect,
      maxRetries: 2,
      timers,
      getState: () => 0,
    });

    retry.schedule();
    fireTimer(timers, 0);
    await flush();
    fireTimer(timers, 1);
    await flush();

    expect(connect).toHaveBeenCalledTimes(2);
    expect(delays(timers)).toEqual([1000, 2000]);
    expect(timers.setTimeout).toHaveBeenCalledTimes(2);
  });

  it('resumes a fresh retry cycle after a later disconnection', async () => {
    const timers = makeTimers();
    const connect = jest
      .fn()
      .mockResolvedValueOnce(true)
      .mockResolvedValueOnce(false)
      .mockResolvedValueOnce(true);
    const retry = createConnectionRetry({
      env: {},
      logger: makeLogger(),
      connect,
      timers,
      getState: () => 0,
    });

    await retry.start();
    expect(connect).toHaveBeenCalledTimes(1);
    expect(retry.snapshot().paused).toBe(true);
    expect(timers.setTimeout).not.toHaveBeenCalled();

    retry.resume();
    expect(retry.snapshot().paused).toBe(false);
    expect(timers.setTimeout).toHaveBeenCalledTimes(1);

    fireTimer(timers, 0);
    await flush();
    fireTimer(timers, 1);
    await flush();

    expect(connect).toHaveBeenCalledTimes(3);
    expect(retry.snapshot().paused).toBe(true);
    expect(timers.setTimeout).toHaveBeenCalledTimes(2);
  });

  it('does not attempt connection while the driver is connecting or reconnecting', async () => {
    const timers = makeTimers();
    const connect = jest.fn();
    const retry = createConnectionRetry({
      env: {},
      logger: makeLogger(),
      connect,
      timers,
      getState: () => 2,
    });

    await retry.start();

    expect(connect).not.toHaveBeenCalled();
    expect(timers.setTimeout).toHaveBeenCalledTimes(1);
  });

  it('does not overlap connection attempts', async () => {
    let resolveConnection;
    const connect = jest.fn(
      () =>
        new Promise((resolve) => {
          resolveConnection = resolve;
        }),
    );
    const retry = createConnectionRetry({
      env: {},
      logger: makeLogger(),
      connect,
      timers: makeTimers(),
      getState: () => 0,
    });

    const first = retry.start();
    const second = retry.start();

    expect(connect).toHaveBeenCalledTimes(1);

    resolveConnection(true);
    await Promise.all([first, second]);
    expect(retry.snapshot().attempt).toBe(0);
  });

  it('permanently stops retries on shutdown', async () => {
    const timers = makeTimers();
    const connect = jest.fn().mockResolvedValue(false);
    const retry = createConnectionRetry({
      env: {},
      logger: makeLogger(),
      connect,
      timers,
      getState: () => 0,
    });

    retry.schedule();
    retry.stop();
    fireTimer(timers, 0);
    await flush();
    retry.resume();

    expect(connect).not.toHaveBeenCalled();
    expect(timers.clearTimeout).toHaveBeenCalledWith('timer');
    expect(retry.snapshot().stopped).toBe(true);
  });
});
