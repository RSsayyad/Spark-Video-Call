import { registerSchema, loginSchema, updateProfileSchema } from '../validators/auth.validator.js';
import { validatePayload } from '../validators/meeting.validator.js';
import { registerUser, loginUser, updateUserProfile } from '../services/auth.service.js';
import { AUTH_COOKIE_NAME, GUEST_COOKIE_NAME, getCookieOptions } from '../utils/jwt.js';
import { AppError } from '../utils/AppError.js';

export async function register(req, res, next) {
  try {
    const parsed = validatePayload(registerSchema, req.body);
    if (!parsed.ok) {
      throw new AppError('Validation failed', 400, 'VALIDATION_ERROR', parsed.errors);
    }

    const { user, token } = await registerUser(parsed.data);
    res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions());
    res.clearCookie(GUEST_COOKIE_NAME, { path: '/' });
    res.status(201).json({ user });
  } catch (err) {
    next(err);
  }
}

export async function login(req, res, next) {
  try {
    const parsed = validatePayload(loginSchema, req.body);
    if (!parsed.ok) {
      throw new AppError('Validation failed', 400, 'VALIDATION_ERROR', parsed.errors);
    }

    const { user, token } = await loginUser(parsed.data);
    res.cookie(AUTH_COOKIE_NAME, token, getCookieOptions());
    res.clearCookie(GUEST_COOKIE_NAME, { path: '/' });
    res.json({ user });
  } catch (err) {
    next(err);
  }
}

export async function logout(_req, res) {
  res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
  res.clearCookie(GUEST_COOKIE_NAME, { path: '/' });
  res.json({ message: 'Logged out successfully' });
}

export async function me(req, res) {
  res.json({ user: req.user.toPublicJSON() });
}

export async function updateProfile(req, res, next) {
  try {
    const parsed = validatePayload(updateProfileSchema, req.body);
    if (!parsed.ok) {
      throw new AppError('Validation failed', 400, 'VALIDATION_ERROR', parsed.errors);
    }
    const user = await updateUserProfile(req.user._id, parsed.data);
    res.json({ user });
  } catch (err) {
    next(err);
  }
}
