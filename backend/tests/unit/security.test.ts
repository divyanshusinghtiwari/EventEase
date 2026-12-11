import { BcryptPasswordHasher } from '../../src/infrastructure/security/BcryptPasswordHasher';
import { JwtTokenService } from '../../src/infrastructure/security/JwtTokenService';
import { UnauthorizedError } from '../../src/domain/errors/AppErrors';

describe('BcryptPasswordHasher', () => {
  const hasher = new BcryptPasswordHasher(4);

  it('hashes a plaintext password so the hash differs from plaintext', async () => {
    const plain = 'StrongPass1';
    const hash = await hasher.hash(plain);

    expect(hash).toBeDefined();
    expect(hash).not.toBe(plain);
    expect(hash.startsWith('$2')).toBe(true);
  });

  it('verifies matching passwords and rejects mismatched passwords', async () => {
    const hash = await hasher.hash('StrongPass1');

    await expect(hasher.compare('StrongPass1', hash)).resolves.toBe(true);
    await expect(hasher.compare('WrongPass1', hash)).resolves.toBe(false);
  });
});

describe('JwtTokenService', () => {
  const secret = 'test-jwt-secret-key-for-unit-tests';

  it('throws if constructed with an empty secret', () => {
    expect(() => new JwtTokenService('', '1h')).toThrow();
  });

  it('signs and verifies a token payload with userId and role', () => {
    const tokenService = new JwtTokenService(secret, '1h');
    const token = tokenService.sign({ userId: 'user-123', role: 'user' });

    const payload = tokenService.verify(token);
    expect(payload.userId).toBe('user-123');
    expect(payload.role).toBe('user');
  });

  it('rejects malformed or tampered tokens with UnauthorizedError', () => {
    const tokenService = new JwtTokenService(secret, '1h');

    expect(() => tokenService.verify('not.a.valid.token')).toThrow(UnauthorizedError);

    const otherService = new JwtTokenService('different-secret', '1h');
    const forgedToken = otherService.sign({ userId: 'user-123', role: 'admin' });
    expect(() => tokenService.verify(forgedToken)).toThrow(UnauthorizedError);
  });

  it('rejects expired tokens with UnauthorizedError', async () => {
    const tokenService = new JwtTokenService(secret, '1ms');
    const token = tokenService.sign({ userId: 'user-123', role: 'user' });

    await new Promise((resolve) => setTimeout(resolve, 25));

    expect(() => tokenService.verify(token)).toThrow(UnauthorizedError);
  });
});
