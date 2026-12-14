const AuditLog = require('../models/auditLog.model');

async function record({
  organizationId,
  actorId,
  action,
  targetType,
  targetId,
  metadata = {},
  requestId = null,
  session,
}) {
  const [entry] = await AuditLog.create(
    [
      {
        organizationId,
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
