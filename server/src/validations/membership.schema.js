const { z } = require('zod');
const { INVITABLE_ROLES } = require('../config/constants');

const changeRoleSchema = z.strictObject({
  role: z.enum(INVITABLE_ROLES),
});

module.exports = { changeRoleSchema };
