const helmet = require('helmet');

function createSecurityMiddleware() {
  return helmet();
}

module.exports = { createSecurityMiddleware };
