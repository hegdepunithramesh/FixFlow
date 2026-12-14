const { AppError } = require('../utils/AppError');

function createReadinessGate(readiness) {
  return (req, _res, next) => {
    if (!readiness || readiness.isReady()) {
      return next();
    }
    return next(new AppError(503, 'NOT_READY', 'Application is not ready'));
  };
}

module.exports = { createReadinessGate };
