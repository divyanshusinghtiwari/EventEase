import express, { Express } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { healthRouter } from './routes/healthRoutes';
import { createAuthRouter } from './routes/authRoutes';
import { createEventRouter } from './routes/eventRoutes';
import { createBookingRouter } from './routes/bookingRoutes';
import { errorMiddleware } from './middlewares/errorMiddleware';

export function createApp(): Express {
  const app = express();

  const trustProxyHops = Number(process.env.TRUST_PROXY_HOPS);
  if (Number.isInteger(trustProxyHops) && trustProxyHops > 0) {
    app.set('trust proxy', trustProxyHops);
  }

  // API server only serves JSON responses; keep strict CSP disabled so SPA consumers are not broken.
  app.use(
    helmet({
      contentSecurityPolicy: false,
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  app.use(
    cors({
      origin: process.env.CORS_ORIGIN || 'http://localhost:5173',
    }),
  );
  app.use(express.json());

  app.use('/api', healthRouter);
  app.use('/api/auth', createAuthRouter());
  app.use('/api/events', createEventRouter());
  app.use('/api/bookings', createBookingRouter());

  // Catch unmatched /api/* endpoints with the standard JSON error envelope;
  // non-API routes outside /api remain unhandled by the API router.
  app.use('/api', (_req, res) => {
    res.status(404).json({
      error: {
        code: 'NOT_FOUND',
        message: 'Route not found',
      },
    });
  });

  app.use(errorMiddleware);

  return app;
}
