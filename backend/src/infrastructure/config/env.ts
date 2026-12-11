export interface RuntimeEnv {
  port: number;
  nodeEnv: string;
  mongoUri: string;
  jwtSecret: string;
  jwtExpiresIn: string;
  corsOrigin: string;
}

const MIN_JWT_SECRET_LENGTH = 32;
const DISALLOWED_PLACEHOLDER_SECRETS = new Set([
  'replace-with-a-strong-random-secret',
  'changeme',
  'secret',
  'jwt-secret',
]);

export function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    throw new Error('JWT_SECRET environment variable must be configured');
  }
  if (DISALLOWED_PLACEHOLDER_SECRETS.has(secret.toLowerCase())) {
    throw new Error('JWT_SECRET environment variable must not use a placeholder value');
  }
  if (secret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(
      `JWT_SECRET environment variable must be at least ${MIN_JWT_SECRET_LENGTH} characters long`,
    );
  }
  return secret;
}

export function getJwtExpiresIn(): string {
  return process.env.JWT_EXPIRES_IN?.trim() || '1d';
}

export function loadRuntimeEnv(): RuntimeEnv {
  const mongoUri = process.env.MONGO_URI?.trim();
  if (!mongoUri) {
    throw new Error('MONGO_URI environment variable must be configured');
  }

  const jwtSecret = getJwtSecret();

  return {
    port: Number(process.env.PORT) || 5000,
    nodeEnv: process.env.NODE_ENV || 'development',
    mongoUri,
    jwtSecret,
    jwtExpiresIn: getJwtExpiresIn(),
    corsOrigin: process.env.CORS_ORIGIN || 'http://localhost:5173',
  };
}
