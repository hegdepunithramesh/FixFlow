const { z } = require('zod');

const emailSchema = z.string().trim().toLowerCase().email('Invalid email').max(254);
const passwordSchema = z.string().min(8).max(128);

const registerSchema = z.strictObject({
  name: z.string().trim().min(2).max(100),
  email: emailSchema,
  password: passwordSchema,
});

const loginSchema = z.strictObject({
  email: emailSchema,
  password: z.string().min(1).max(128),
});

module.exports = { registerSchema, loginSchema };
