const mongoose = require('mongoose');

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

let errorListenerRegistered = false;

function getDatabaseState() {
  return mongoose.connection.readyState;
}

function registerErrorListener(logger) {
  if (errorListenerRegistered) return;
  mongoose.connection.on('error', (error) => {
    logger.error({ err: error.message }, 'MongoDB connection error');
  });
  errorListenerRegistered = true;
}

async function connectDatabase(env, logger) {
  mongoose.set('strictQuery', true);
  registerErrorListener(logger);

  try {
    await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
    logger.info('MongoDB connected');
    return true;
  } catch (error) {
    // The API still starts; /ready and the API gate remain closed.
    logger.error(
      { err: error.message },
      'MongoDB connection failed; readiness will report not ready',
    );
    return false;
  }
}

/**
 * Retry controller for the initial connection and later reconnections.
 *
 * maxRetries counts retries after the initial connectDatabase() call. With the
 * default 5, scheduled delays are 1s, 2s, 4s, 8s and 16s. maxAttempts is kept
 * as a backwards-compatible alias for maxRetries.
 */
function createConnectionRetry({
  env,
  logger,
  connect = connectDatabase,
  maxRetries,
  maxAttempts,
  baseDelayMs = 1000,
  timers = defaultTimers,
  getState = getDatabaseState,
} = {}) {
  const retryLimit = maxRetries ?? maxAttempts ?? 5;
  let attempt = 0;
  let inFlight = null;
  let retryTimer = null;
  let stopped = false;
  let paused = false;

  function clearRetry() {
    if (retryTimer !== null) {
      timers.clearTimeout(retryTimer);
      retryTimer = null;
    }
  }

  function scheduleNext() {
    if (stopped || paused || retryTimer !== null) return;
    const delay = baseDelayMs * 2 ** Math.min(Math.max(attempt - 1, 0), 5);
    retryTimer = timers.setTimeout(() => {
      retryTimer = null;
      void attemptNow();
    }, delay);
  }

  async function attemptNow() {
    if (stopped || paused) return false;
    if (inFlight) return inFlight;

    const state = getState();
    if (state === 1) {
      pause();
      return true;
    }
    if (state === 2 || state === 3) {
      // Connecting or disconnecting: wait rather than calling mongoose.connect again.
      scheduleNext();
      return false;
    }

    inFlight = (async () => {
      try {
        const connected = await connect(env, logger);
        if (connected) {
          pause();
          attempt = 0;
          return true;
        }
        if (stopped || paused) {
          attempt = 0;
          return false;
        }

        attempt += 1;
        if (attempt > retryLimit) {
          logger.error({ event: 'database.retry_exhausted', attempts: attempt }, 'giving up');
          return false;
        }

        scheduleNext();
        return false;
      } finally {
        inFlight = null;
      }
    })();

    return inFlight;
  }

  function schedule() {
    if (stopped || paused || retryTimer !== null || inFlight) return;
    attempt = 1;
    scheduleNext();
  }

  function pause() {
    paused = true;
    clearRetry();
  }

  function resume({ immediate = false } = {}) {
    if (stopped) return undefined;
    paused = false;
    attempt = 0;
    clearRetry();

    if (immediate) return attemptNow();
    scheduleNext();
    return undefined;
  }

  function stop() {
    stopped = true;
    paused = true;
    clearRetry();
  }

  function snapshot() {
    return {
      attempt,
      stopped,
      paused,
      scheduled: retryTimer !== null,
      inFlight: inFlight !== null,
    };
  }

  return { start: attemptNow, schedule, pause, resume, stop, snapshot };
}

async function disconnectDatabase(logger) {
  if (getDatabaseState() === 0) {
    return;
  }
  await mongoose.disconnect();
  logger.info('MongoDB disconnected');
}

module.exports = {
  connectDatabase,
  createConnectionRetry,
  disconnectDatabase,
  getDatabaseState,
};
