function validate(schemas = {}) {
  return (req, _res, next) => {
    const parsed = {};

    for (const [key, schema] of Object.entries(schemas)) {
      if (!schema) continue;
      const result = schema.safeParse(req[key]);
      if (!result.success) return next(result.error);
      parsed[key] = result.data;
    }

    req.parsed = { ...(req.parsed || {}), ...parsed };
    return next();
  };
}

module.exports = { validate };
