import { NextFunction, Request, Response } from 'express';
import { ITokenService } from '../../application/ports/ITokenService';
import { UnauthorizedError } from '../../domain/errors/AppErrors';
import type {} from '../types/express';

export function createAuthMiddleware(tokenService: ITokenService) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      next(new UnauthorizedError('Authentication token is required'));
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token) {
      next(new UnauthorizedError('Authentication token is required'));
      return;
    }

    try {
      const payload = tokenService.verify(token);
      req.user = {
        userId: payload.userId,
        role: payload.role,
      };
      next();
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        next(error);
        return;
      }
      next(new UnauthorizedError('Invalid or expired token'));
    }
  };
}
