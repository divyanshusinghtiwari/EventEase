import { AuthService } from '../../src/application/services/AuthService';
import { IUserRepository } from '../../src/domain/repositories/IUserRepository';
import { IPasswordHasher } from '../../src/application/ports/IPasswordHasher';
import { ITokenService } from '../../src/application/ports/ITokenService';
import { User } from '../../src/domain/entities/User';
import {
  ConflictError,
  UnauthorizedError,
  ValidationError,
} from '../../src/domain/errors/AppErrors';

describe('AuthService', () => {
  let userRepo: jest.Mocked<IUserRepository>;
  let passwordHasher: jest.Mocked<IPasswordHasher>;
  let tokenService: jest.Mocked<ITokenService>;
  let authService: AuthService;

  const sampleUser: User = {
    id: 'user-1',
    name: 'Alice Tester',
    email: 'alice@example.com',
    passwordHash: '$2a$10$hashedvalue',
    role: 'user',
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
  };

  beforeEach(() => {
    userRepo = {
      findByEmail: jest.fn(),
      findById: jest.fn(),
      create: jest.fn(),
    };
    passwordHasher = {
      hash: jest.fn(),
      compare: jest.fn(),
    };
    tokenService = {
      sign: jest.fn(),
      verify: jest.fn(),
    };
    authService = new AuthService(userRepo, passwordHasher, tokenService);
  });

  describe('register', () => {
    it('registers a valid user with role "user", hashes password, and omits passwordHash', async () => {
      userRepo.findByEmail.mockResolvedValue(null);
      passwordHasher.hash.mockResolvedValue('$2a$10$hashedvalue');
      userRepo.create.mockResolvedValue(sampleUser);
      tokenService.sign.mockReturnValue('signed-jwt-token');

      const result = await authService.register({
        name: '  Alice Tester  ',
        email: '  Alice@Example.com ',
        password: 'Password1',
      });

      expect(userRepo.findByEmail).toHaveBeenCalledWith('alice@example.com');
      expect(passwordHasher.hash).toHaveBeenCalledWith('Password1');
      expect(userRepo.create).toHaveBeenCalledWith({
        name: 'Alice Tester',
        email: 'alice@example.com',
        passwordHash: '$2a$10$hashedvalue',
        role: 'user',
      });
      expect(tokenService.sign).toHaveBeenCalledWith({
        userId: 'user-1',
        role: 'user',
      });
      expect(result.token).toBe('signed-jwt-token');
      expect(result.user).toEqual({
        id: 'user-1',
        name: 'Alice Tester',
        email: 'alice@example.com',
        role: 'user',
        createdAt: sampleUser.createdAt,
      });
      expect((result.user as unknown as Record<string, unknown>).passwordHash).toBeUndefined();
    });

    it('rejects duplicate email addresses with ConflictError', async () => {
      userRepo.findByEmail.mockResolvedValue(sampleUser);

      await expect(
        authService.register({
          name: 'Alice Tester',
          email: 'alice@example.com',
          password: 'Password1',
        }),
      ).rejects.toThrow(ConflictError);

      expect(userRepo.create).not.toHaveBeenCalled();
    });

    it.each(['invalid-email', 'alice@', '@example.com', ''])(
      'rejects invalid email "%s" with ValidationError',
      async (badEmail) => {
        await expect(
          authService.register({
            name: 'Alice Tester',
            email: badEmail,
            password: 'Password1',
          }),
        ).rejects.toThrow(ValidationError);
      },
    );

    it.each(['short1A', 'alllowercase1', 'ALLUPPERCASE1', 'NoDigitsHere', ''])(
      'rejects weak password "%s" with ValidationError',
      async (weakPassword) => {
        await expect(
          authService.register({
            name: 'Alice Tester',
            email: 'alice@example.com',
            password: weakPassword,
          }),
        ).rejects.toThrow(ValidationError);
      },
    );

    it('rejects missing or too-short name with ValidationError', async () => {
      await expect(
        authService.register({
          name: ' ',
          email: 'alice@example.com',
          password: 'Password1',
        }),
      ).rejects.toThrow(ValidationError);
    });
  });

  describe('login', () => {
    it('authenticates valid credentials and returns JWT and safe user object', async () => {
      userRepo.findByEmail.mockResolvedValue(sampleUser);
      passwordHasher.compare.mockResolvedValue(true);
      tokenService.sign.mockReturnValue('login-jwt-token');

      const result = await authService.login({
        email: 'ALICE@example.com',
        password: 'Password1',
      });

      expect(userRepo.findByEmail).toHaveBeenCalledWith('alice@example.com');
      expect(passwordHasher.compare).toHaveBeenCalledWith('Password1', '$2a$10$hashedvalue');
      expect(result.token).toBe('login-jwt-token');
      expect(result.user.email).toBe('alice@example.com');
      expect((result.user as unknown as Record<string, unknown>).passwordHash).toBeUndefined();
    });

    it('rejects unknown email addresses with UnauthorizedError', async () => {
      userRepo.findByEmail.mockResolvedValue(null);

      await expect(
        authService.login({
          email: 'unknown@example.com',
          password: 'Password1',
        }),
      ).rejects.toThrow(UnauthorizedError);
    });

    it('rejects incorrect passwords with UnauthorizedError', async () => {
      userRepo.findByEmail.mockResolvedValue(sampleUser);
      passwordHasher.compare.mockResolvedValue(false);

      await expect(
        authService.login({
          email: 'alice@example.com',
          password: 'WrongPassword1',
        }),
      ).rejects.toThrow(UnauthorizedError);
    });

    it('rejects missing credentials with ValidationError', async () => {
      await expect(
        authService.login({
          email: '',
          password: 'Password1',
        }),
      ).rejects.toThrow(ValidationError);

      await expect(
        authService.login({
          email: 'alice@example.com',
          password: '',
        }),
      ).rejects.toThrow(ValidationError);
    });
  });
});
