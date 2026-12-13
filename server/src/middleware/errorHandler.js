const { ZodError } = require('zod');
const { AppError } = require('../utils/AppError');

function createNotFoundHandler() {
  return (req, res, next) => next(new AppError(404, 'NOT_FOUND', 'Endpoint not found'));
}

function createErrorHandler(logger) {
  return (err, req, res, next) => {
    if (res.headersSent) {
      return next(err);
    }

    let status = 500;
    let code = 'INTERNAL';
    let message = 'Internal server error';
    let details;

    if (err instanceof AppError) {
      ({ status, code, message, details } = err);
    } else if (err instanceof ZodError) {
      status = 400;
      code = 'VALIDATION_ERROR';
      message = 'Request validation failed';
      details = err.flatten().fieldErrors;
    } else if (err instanceof SyntaxError && 'body' in err) {
      status = 400;
      code = 'BAD_REQUEST';
      message = 'Malformed JSON body';
    }

    const logPayload = { reqId: req?.id, err: err.message };
    if (err && err.code === 11000) {
      const index = err.keyPattern ? Object.keys(err.keyPattern).join(',') : 'unknown';
      logger.warn({ reqId: req?.id, code: 'DUPLICATE_KEY', index }, 'duplicate key rejected');
    } else if (status >= 500) {
      logger.error(logPayload, 'unhandled error');
    } else {
      logger.warn(logPayload, 'request rejected');
    }

    const body = { success: false, error: { code, message } };
    if (details && [400, 409].includes(status)) {
      body.error.details = details;
    }

    return res.status(status).json(body);
  };
}

module.exports = { createNotFoundHandler, createErrorHandler };
