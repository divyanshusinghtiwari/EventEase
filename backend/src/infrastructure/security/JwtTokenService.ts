import jwt from 'jsonwebtoken';
import { ITokenService, TokenPayload } from '../../application/ports/ITokenService';
import { UserRole } from '../../domain/entities/User';
import { UnauthorizedError } from '../../domain/errors/AppErrors';

function isUserRole(value: unknown): value is UserRole {
  return value === 'user' || value === 'admin';
}

export class JwtTokenService implements ITokenService {
  private readonly secret: string;
  private readonly expiresIn: string;

  constructor(secret: string, expiresIn = '1d') {
    if (!secret || secret.trim().length === 0) {
      throw new Error('JWT_SECRET must be a non-empty string');
    }
    this.secret = secret;
    this.expiresIn = expiresIn;
  }

  sign(payload: TokenPayload): string {
    return jwt.sign(payload, this.secret, {
      algorithm: 'HS256',
      expiresIn: this.expiresIn as jwt.SignOptions['expiresIn'],
    });
  }

  verify(token: string): TokenPayload {
    try {
      const decoded = jwt.verify(token, this.secret, {
        algorithms: ['HS256'],
      });
      if (
        typeof decoded !== 'object' ||
        decoded === null ||
        typeof decoded.userId !== 'string' ||
        !isUserRole(decoded.role)
      ) {
        throw new UnauthorizedError('Invalid or expired token');
      }
      return {
        userId: decoded.userId,
        role: decoded.role,
      };
    } catch (error) {
      if (error instanceof UnauthorizedError) {
        throw error;
      }
      throw new UnauthorizedError('Invalid or expired token');
    }
  }
}
