import { ITokenService, TokenPayload } from '../../application/ports/ITokenService';
import { getJwtExpiresIn, getJwtSecret } from '../config/env';
import { JwtTokenService } from './JwtTokenService';

export class EnvJwtTokenService implements ITokenService {
  private getService(): JwtTokenService {
    return new JwtTokenService(getJwtSecret(), getJwtExpiresIn());
  }

  sign(payload: TokenPayload): string {
    return this.getService().sign(payload);
  }

  verify(token: string): TokenPayload {
    return this.getService().verify(token);
  }
}
