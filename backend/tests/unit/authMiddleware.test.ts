import { Request, Response, NextFunction } from 'express';
import { createAuthMiddleware } from '../../src/presentation/middlewares/authMiddleware';
import { requireRole } from '../../src/presentation/middlewares/roleMiddleware';
import { ITokenService } from '../../src/application/ports/ITokenService';
import {
  ForbiddenError,
  UnauthorizedError,
} from '../../src/domain/errors/AppErrors';

describe('authMiddleware and roleMiddleware', () => {
  let tokenService: jest.Mocked<ITokenService>;
  let next: jest.MockedFunction<NextFunction>;

  beforeEach(() => {
    tokenService = {
      sign: jest.fn(),
      verify: jest.fn(),
    };
    next = jest.fn();
  });

  describe('createAuthMiddleware', () => {
    it('rejects requests without an Authorization header', () => {
      const middleware = createAuthMiddleware(tokenService);
      const req = { headers: {} } as Request;
      const res = {} as Response;

      middleware(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
    });

    it('rejects requests with non-Bearer Authorization scheme', () => {
      const middleware = createAuthMiddleware(tokenService);
      const req = { headers: { authorization: 'Basic abc123' } } as Request;
      const res = {} as Response;

      middleware(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
    });

    it('rejects requests when token verification throws UnauthorizedError', () => {
      const middleware = createAuthMiddleware(tokenService);
      tokenService.verify.mockImplementation(() => {
        throw new UnauthorizedError('Invalid or expired token');
      });
      const req = { headers: { authorization: 'Bearer bad-token' } } as Request;
      const res = {} as Response;

      middleware(req, res, next);

      expect(next).toHaveBeenCalledTimes(1);
      expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
    });

    it('attaches req.user and calls next() on valid Bearer token', () => {
      const middleware = createAuthMiddleware(tokenService);
      tokenService.verify.mockReturnValue({ userId: 'u-1', role: 'user' });
      const req = { headers: { authorization: 'Bearer valid-token' } } as Request;
      const res = {} as Response;

      middleware(req, res, next);

      expect(tokenService.verify).toHaveBeenCalledWith('valid-token');
      expect(req.user).toEqual({ userId: 'u-1', role: 'user' });
      expect(next).toHaveBeenCalledWith();
    });
  });

  describe('requireRole("admin")', () => {
    const adminOnly = requireRole('admin');

    it('passes UnauthorizedError when req.user is missing', () => {
      const req = {} as Request;
      const res = {} as Response;

      adminOnly(req, res, next);

      expect(next.mock.calls[0][0]).toBeInstanceOf(UnauthorizedError);
    });

    it('passes ForbiddenError when req.user has role "user"', () => {
      const req = { user: { userId: 'u-1', role: 'user' } } as Request;
      const res = {} as Response;

      adminOnly(req, res, next);

      expect(next.mock.calls[0][0]).toBeInstanceOf(ForbiddenError);
    });

    it('calls next() when req.user has role "admin"', () => {
      const req = { user: { userId: 'a-1', role: 'admin' } } as Request;
      const res = {} as Response;

      adminOnly(req, res, next);

      expect(next).toHaveBeenCalledWith();
    });
  });
});
