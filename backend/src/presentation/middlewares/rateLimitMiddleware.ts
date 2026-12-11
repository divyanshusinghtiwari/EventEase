import { rateLimit, type RateLimitRequestHandler } from 'express-rate-limit';

const DEFAULT_WINDOW_MS = 15 * 60 * 1000;
const DEFAULT_MAX_ATTEMPTS = 20;

function resolveAuthRateLimitMax(): number {
  const raw = process.env.AUTH_RATE_LIMIT_MAX?.trim();
  if (!raw) {
    return DEFAULT_MAX_ATTEMPTS;
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed < 1) {
    return DEFAULT_MAX_ATTEMPTS;
  }
  return parsed;
}

/**
 * Rate limiter protecting authentication endpoints against brute-force and credential stuffing.
 */
export function createAuthRateLimiter(): RateLimitRequestHandler {
  return rateLimit({
    windowMs: DEFAULT_WINDOW_MS,
    limit: resolveAuthRateLimitMax(),
    standardHeaders: true,
    legacyHeaders: false,
    handler: (_req, res) => {
      res.status(429).json({
        error: {
          code: 'RATE_LIMIT_EXCEEDED',
          message: 'Too many authentication attempts, please try again later',
        },
      });
    },
  });
}
