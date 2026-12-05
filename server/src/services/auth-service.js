import bcrypt from "bcrypt";
import { UniqueConstraintError } from "sequelize";
import { User } from "../models/index.js";
import { AppError } from "../utils/errors.js";
import { hashToken, signAccessToken, signRefreshToken, verifyRefreshToken } from "../utils/tokens.js";

const present = (user) => ({
  id: user.id,
  name: user.name,
  email: user.email,
  createdAt: user.createdAt
});

/**
 * Single active session policy (rapid-release scope): issuing a new session
 * overwrites refreshTokenHash on the user record, revoking any previous device's
 * refresh token.
 */
async function issueSession(user) {
  const refreshToken = signRefreshToken(user);
  await user.update({ refreshTokenHash: hashToken(refreshToken) });
  return {
    accessToken: signAccessToken(user),
    refreshToken,
    user: present(user)
  };
}

export async function register(data) {
  const normalizedEmail = data.email.trim().toLowerCase();
  const existing = await User.findOne({ where: { email: normalizedEmail } });
  if (existing) {
    throw new AppError(409, "EMAIL_EXISTS", "An account with that email already exists.");
  }
  const passwordHash = await bcrypt.hash(data.password, 12);
  try {
    const user = await User.create({
      name: data.name.trim(),
      email: normalizedEmail,
      passwordHash
    });
    return await issueSession(user);
  } catch (error) {
    if (error instanceof UniqueConstraintError || error?.name === "SequelizeUniqueConstraintError") {
      throw new AppError(409, "EMAIL_EXISTS", "An account with that email already exists.");
    }
    throw error;
  }
}

export async function login(data) {
  const normalizedEmail = data.email.trim().toLowerCase();
  const user = await User.findOne({ where: { email: normalizedEmail } });
  if (!user || !(await bcrypt.compare(data.password, user.passwordHash))) {
    throw new AppError(401, "INVALID_CREDENTIALS", "Invalid email or password.");
  }
  return issueSession(user);
}

export async function refresh(raw) {
  if (!raw || typeof raw !== "string") {
    throw new AppError(401, "INVALID_REFRESH_TOKEN", "Your session has expired. Please sign in again.");
  }
  let payload;
  try {
    payload = verifyRefreshToken(raw);
  } catch {
    throw new AppError(401, "INVALID_REFRESH_TOKEN", "Your session has expired. Please sign in again.");
  }

  const user = await User.findByPk(payload.sub);
  if (!user) {
    throw new AppError(401, "INVALID_REFRESH_TOKEN", "Your session has expired. Please sign in again.");
  }

  const incomingHash = hashToken(raw);
  const nextRefreshToken = signRefreshToken(user);
  const nextHash = hashToken(nextRefreshToken);

  // Atomic compare-and-swap prevents concurrent refresh races from issuing two valid successors.
  const [updatedCount] = await User.update(
    { refreshTokenHash: nextHash },
    { where: { id: user.id, refreshTokenHash: incomingHash } }
  );

  if (updatedCount !== 1) {
    throw new AppError(401, "INVALID_REFRESH_TOKEN", "Your session has expired. Please sign in again.");
  }

  return {
    accessToken: signAccessToken(user),
    refreshToken: nextRefreshToken,
    user: present(user)
  };
}

export async function logout(raw) {
  if (!raw || typeof raw !== "string") return;
  try {
    const payload = verifyRefreshToken(raw);
    await User.update(
      { refreshTokenHash: null },
      { where: { id: payload.sub, refreshTokenHash: hashToken(raw) } }
    );
  } catch {
    /* Clearing the cookie remains safe for an expired or malformed token. */
  }
}

export async function currentUser(id) {
  const user = await User.findByPk(id);
  if (!user) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication is required.");
  }
  return present(user);
}

export async function updateProfile(userId, { name, currentPassword, password }) {
  const user = await User.findByPk(userId);
  if (!user) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication is required.");
  }

  const updates = { name: name.trim() };
  let passwordChanged = false;

  if (password !== undefined) {
    if (!currentPassword) {
      throw new AppError(400, "CURRENT_PASSWORD_REQUIRED", "Current password is required to set a new password.");
    }
    const matches = await bcrypt.compare(currentPassword, user.passwordHash);
    if (!matches) {
      throw new AppError(401, "INVALID_CREDENTIALS", "Current password is incorrect.");
    }
    updates.passwordHash = await bcrypt.hash(password, 12);
    updates.refreshTokenHash = null;
    passwordChanged = true;
  }

  await user.update(updates);
  return {
    user: present(user),
    passwordChanged
  };
}
