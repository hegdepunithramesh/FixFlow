const defaultTimers = {
  setTimeout(callback, delay) {
    const timer = setTimeout(callback, delay);
    timer?.unref?.();
    return timer;
  },
  clearTimeout(timer) {
    clearTimeout(timer);
  },
};

function createReadiness({
  logger,
  ensureCriticalIndexes,
  retryDelayMs = 5000,
  timers = defaultTimers,
} = {}) {
  let state = {
    dbConnected: false,
    indexesReady: false,
    ready: false,
    attempts: 0,
    lastError: null,
  };
  let generation = 0;
  let inFlight = null;
  let inFlightGeneration = null;
  let retryTimer = null;
  let stopListening = null;

  function snapshot() {
    return { ...state };
  }

  function isReady() {
    return state.ready;
  }

  function clearRetry() {
    if (retryTimer !== null) {
      timers.clearTimeout(retryTimer);
      retryTimer = null;
    }
  }

  function scheduleRetry() {
    if (!state.dbConnected || retryTimer !== null) return;

    const retryGeneration = generation;
    const backoff = retryDelayMs * Math.min(Math.max(state.attempts, 1), 5);
    retryTimer = timers.setTimeout(() => {
      retryTimer = null;
      if (generation === retryGeneration && state.dbConnected) {
        void refresh();
      }
    }, backoff);
  }

  async function refresh() {
    if (!state.dbConnected) return snapshot();
    if (inFlight && inFlightGeneration === generation) return inFlight;

    const attemptGeneration = generation;
    state.indexesReady = false;
    state.ready = false;

    const attempt = (async () => {
      try {
        await ensureCriticalIndexes(logger);

        // A stale attempt must never reopen readiness for a newer connection.
        if (generation !== attemptGeneration || !state.dbConnected) {
          return snapshot();
        }

        state.indexesReady = true;
        state.ready = true;
        state.attempts = 0;
        state.lastError = null;
        logger?.info({ event: 'readiness.ready' }, 'application ready');
      } catch (error) {
        // A stale failure must not mutate state or schedule retries for a newer connection.
        if (generation === attemptGeneration && state.dbConnected) {
          state.indexesReady = false;
          state.ready = false;
          state.attempts += 1;
          state.lastError = 'Critical index initialization failed';
          logger?.error(
            { event: 'readiness.index_failure', err: error.message },
            'application not ready',
          );
          scheduleRetry();
        }
      } finally {
        if (inFlightGeneration === attemptGeneration) {
          inFlight = null;
          inFlightGeneration = null;
        }
      }
      return snapshot();
    })();

    inFlight = attempt;
    inFlightGeneration = attemptGeneration;
    return attempt;
  }

  function markConnected() {
    generation += 1;
    clearRetry();
    state.dbConnected = true;
    return refresh();
  }

  function markDisconnected() {
    generation += 1;
    clearRetry();
    state.dbConnected = false;
    state.indexesReady = false;
    state.ready = false;
    state.lastError = 'Database disconnected';
  }

  function listen(connection) {
    const onConnected = () => {
      void markConnected();
    };
    const onDisconnected = () => markDisconnected();
    const onClose = () => markDisconnected();

    connection.on('connected', onConnected);
    connection.on('disconnected', onDisconnected);
    connection.on('close', onClose);

    stopListening = () => {
      connection.off('connected', onConnected);
      connection.off('disconnected', onDisconnected);
      connection.off('close', onClose);
      stopListening = null;
    };

    return stopListening;
  }

  function stop() {
    // Invalidate any in-flight attempt so a late success cannot reopen readiness.
    generation += 1;
    state.dbConnected = false;
    state.indexesReady = false;
    state.ready = false;
    state.lastError = 'Stopped';
    clearRetry();
    if (stopListening) stopListening();
  }

  return {
    isReady,
    snapshot,
    refresh,
    markConnected,
    markDisconnected,
    listen,
    stop,
  };
}

module.exports = { createReadiness };
