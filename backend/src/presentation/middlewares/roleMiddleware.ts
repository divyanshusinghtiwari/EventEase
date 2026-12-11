import { NextFunction, Request, Response } from 'express';
import { UserRole } from '../../domain/entities/User';
import { ForbiddenError, UnauthorizedError } from '../../domain/errors/AppErrors';
import type {} from '../types/express';

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    if (!req.user) {
      next(new UnauthorizedError('Authentication required'));
      return;
    }

    if (!allowedRoles.includes(req.user.role)) {
      next(new ForbiddenError('Insufficient permissions'));
      return;
    }

    next();
  };
}
