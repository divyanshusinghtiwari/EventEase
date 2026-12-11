import { Router } from 'express';
import { AuthService } from '../../application/services/AuthService';
import { MongoUserRepository } from '../../infrastructure/database/MongoUserRepository';
import { BcryptPasswordHasher } from '../../infrastructure/security/BcryptPasswordHasher';
import { EnvJwtTokenService } from '../../infrastructure/security/EnvJwtTokenService';
import { AuthController } from '../controllers/AuthController';
import { createAuthRateLimiter } from '../middlewares/rateLimitMiddleware';

export function createAuthRouter(): Router {
  const router = Router();
  const userRepository = new MongoUserRepository();
  const passwordHasher = new BcryptPasswordHasher();
  const tokenService = new EnvJwtTokenService();
  const authService = new AuthService(userRepository, passwordHasher, tokenService);
  const controller = new AuthController(authService);
  const authRateLimiter = createAuthRateLimiter();

  router.post('/register', authRateLimiter, controller.register);
  router.post('/login', authRateLimiter, controller.login);

  return router;
}
