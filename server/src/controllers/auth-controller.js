import * as auth from "../services/auth-service.js";
import { asyncHandler } from "../utils/errors.js";
import { clearRefreshCookieOptions, refreshCookieOptions } from "../utils/tokens.js";
import { loginSchema, registerSchema, validate } from "../validators/schemas.js";

const sendSession = (res, session, status = 200) => {
  res.cookie("refreshToken", session.refreshToken, refreshCookieOptions());
  res.status(status).json({
    success: true,
    data: { accessToken: session.accessToken, user: session.user }
  });
};

export const register = asyncHandler(async (req, res) =>
  sendSession(res, await auth.register(validate(registerSchema, req.body)), 201)
);

export const login = asyncHandler(async (req, res) =>
  sendSession(res, await auth.login(validate(loginSchema, req.body)))
);

export const refresh = asyncHandler(async (req, res) =>
  sendSession(res, await auth.refresh(req.cookies.refreshToken))
);

export const logout = asyncHandler(async (req, res) => {
  await auth.logout(req.cookies.refreshToken);
  res.clearCookie("refreshToken", clearRefreshCookieOptions());
  res.json({ success: true, data: null });
});

export const me = asyncHandler(async (req, res) =>
  res.json({ success: true, data: await auth.currentUser(req.auth.sub) })
);
