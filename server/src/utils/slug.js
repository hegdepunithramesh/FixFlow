const crypto = require('node:crypto');

function slugify(value) {
  return (
    String(value)
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 80) || 'organization'
  );
}

function generateOrganizationSlug(name) {
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${slugify(name)}-${suffix}`.slice(0, 100);
}

module.exports = { slugify, generateOrganizationSlug };
