const { hashFingerprint } = require('../utils/tokenCrypto');

function createAuthContext(env) {
  return (req, _res, next) => {
    req.authContext = {
      ipHash: hashFingerprint(req.ip, env.FINGERPRINT_HASH_SECRET, 'ip'),
      userAgentHash: hashFingerprint(req.get('user-agent'), env.FINGERPRINT_HASH_SECRET, 'ua'),
    };
    next();
  };
}

module.exports = { createAuthContext };
