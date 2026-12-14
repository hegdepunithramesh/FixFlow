const express = require('express');
const { getDatabaseState } = require('../config/database');

function createHealthRoutes({ getDatabaseState: readState = getDatabaseState, readiness } = {}) {
  const router = express.Router();

  router.get('/health', (_req, res) => {
    return res.status(200).json({ success: true, data: { status: 'ok' } });
  });

  router.get('/ready', (_req, res) => {
    const ready = readiness ? readiness.isReady() : readState() === 1;

    if (ready) {
      return res
        .status(200)
        .json({ success: true, data: { status: 'ready', database: 'connected' } });
    }

    return res.status(503).json({
      success: false,
      error: { code: 'NOT_READY', message: 'Application is not ready' },
    });
  });

  return router;
}

module.exports = { createHealthRoutes };
