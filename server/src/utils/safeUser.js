function toSafeUser(user) {
  if (!user) return null;
  if (typeof user.toPublic === 'function') return user.toPublic();

  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    phone: user.phone ?? null,
    status: user.status,
    avatarUrl: user.avatarUrl,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

module.exports = { toSafeUser };
