function createReconciliationCoordinator({ logger, reconcile }) {
  let inFlight = null;

  function run() {
    if (inFlight) return inFlight;

    inFlight = Promise.resolve()
      .then(() => reconcile(logger))
      .catch((error) => {
        logger.error({ err: error.message }, 'refresh reconciliation failed');
      })
      .finally(() => {
        inFlight = null;
      });

    return inFlight;
  }

  function listen(connection) {
    const handler = () => {
      void run();
    };
    connection.on('connected', handler);
    return () => connection.off('connected', handler);
  }

  return { run, listen };
}

module.exports = { createReconciliationCoordinator };
