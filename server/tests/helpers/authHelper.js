const { randomUUID } = require('node:crypto');
const request = require('supertest');
const User = require('../../src/models/user.model');
const RefreshToken = require('../../src/models/refreshToken.model');
const Delivery = require('../../src/models/refreshTokenDelivery.model');
const { COOKIE_NAME } = require('../../src/config/constants');

const TRUSTED_ORIGIN = 'http://localhost:5173';

async function resetAuthDb() {
  await Promise.all([User.deleteMany({}), RefreshToken.deleteMany({}), Delivery.deleteMany({})]);
}

function uniqueEmail() {
  return `user-${randomUUID()}@example.com`;
}

async function register(app, overrides = {}) {
  const body = {
    onboardingPath: 'OWNER',
    name: 'Test User',
    email: uniqueEmail(),
    phone: '+14155550100',
    password: 'Password123!',
    organization: {
      name: 'Test Organization',
      type: 'other',
      address: '1 Test Street',
      city: 'Testville',
      state: 'TS',
      pinCode: '12345',
    },
    ...overrides,
  };
  const response = await request(app)
    .post('/api/auth/register')
    .set('Origin', TRUSTED_ORIGIN)
    .send(body);
  return { response, body };
}

async function login(app, email, password = 'Password123!') {
  return request(app)
    .post('/api/auth/login')
    .set('Origin', TRUSTED_ORIGIN)
    .send({ email, password });
}

function getRefreshCookie(response) {
  const cookies = response.headers['set-cookie'];
  if (!cookies) return null;
  const entry = cookies.find((value) => value.startsWith(`${COOKIE_NAME}=`));
  if (!entry) return null;
  return entry.split(';')[0].slice(COOKIE_NAME.length + 1);
}

module.exports = {
  TRUSTED_ORIGIN,
  resetAuthDb,
  uniqueEmail,
  register,
  login,
  getRefreshCookie,
};
