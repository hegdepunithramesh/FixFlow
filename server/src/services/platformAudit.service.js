const PlatformAuditLog = require('../models/platformAuditLog.model');

async function record({
  actorId = null,
  action,
  targetType,
  targetId,
  metadata = {},
  requestId = null,
  session,
}) {
  const [entry] = await PlatformAuditLog.create(
    [
      {
        actorId,
        action,
        targetType,
        targetId,
        metadata,
        requestId,
      },
    ],
    { session },
  );

  return entry;
}

module.exports = { record };
