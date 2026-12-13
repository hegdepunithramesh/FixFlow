const { EventEmitter } = require('node:events');
const { createApp } = require('../../src/app');
const { makeTestEnv } = require('../helpers/testEnv');
const { createReconciliationCoordinator } = require('../../src/services/reconciliationCoordinator');

describe('application security configuration', () => {
  it('defaults TRUST_PROXY to 0 in development and 1 in production', () => {
    expect(createApp({ env: makeTestEnv({ NODE_ENV: 'development' }) }).get('trust proxy')).toBe(0);
    expect(
      createApp({ env: makeTestEnv({ NODE_ENV: 'production', TRUST_PROXY: undefined }) }).get(
        'trust proxy',
      ),
    ).toBe(1);
  });

  it('honors an explicit TRUST_PROXY value', () => {
    expect(createApp({ env: makeTestEnv({ TRUST_PROXY: 2 }) }).get('trust proxy')).toBe(2);
  });
});

describe('reconciliation coordinator', () => {
  it('does not overlap reconciliation executions', async () => {
    let resolve;
    const reconcile = jest
      .fn()
      .mockImplementationOnce(
        () =>
          new Promise((done) => {
            resolve = done;
          }),
      )
      .mockResolvedValueOnce(undefined);
    const logger = { error: jest.fn() };
    const coordinator = createReconciliationCoordinator({ logger, reconcile });

    const first = coordinator.run();
    const second = coordinator.run();
    expect(second).toBe(first);
    await Promise.resolve();
    expect(reconcile).toHaveBeenCalledTimes(1);

    resolve();
    await first;
    await coordinator.run();
    expect(reconcile).toHaveBeenCalledTimes(2);
  });

  it('reconciles on MongoDB reconnection events', async () => {
    const reconcile = jest.fn().mockResolvedValue(undefined);
    const logger = { error: jest.fn() };
    const coordinator = createReconciliationCoordinator({ logger, reconcile });
    const connection = new EventEmitter();
    const stop = coordinator.listen(connection);

    connection.emit('connected');
    connection.emit('connected');
    await Promise.resolve();

    expect(reconcile).toHaveBeenCalledTimes(1);
    stop();
    connection.emit('connected');
    expect(reconcile).toHaveBeenCalledTimes(1);
  });
});
