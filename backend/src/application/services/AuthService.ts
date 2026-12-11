import { PublicUser, toPublicUser } from '../../domain/entities/User';
import { ConflictError, UnauthorizedError, ValidationError } from '../../domain/errors/AppErrors';
import { IUserRepository } from '../../domain/repositories/IUserRepository';
import { IPasswordHasher } from '../ports/IPasswordHasher';
import { ITokenService } from '../ports/ITokenService';
import {
  validateAndNormalizeEmail,
  validateName,
  validatePasswordStrength,
} from '../validators/authValidators';

export interface RegisterInput {
  name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface AuthResult {
  token: string;
  user: PublicUser;
}

export class AuthService {
  constructor(
    private readonly userRepository: IUserRepository,
    private readonly passwordHasher: IPasswordHasher,
    private readonly tokenService: ITokenService,
  ) {}

  async register(input: RegisterInput): Promise<AuthResult> {
    const name = validateName(input.name);
    const email = validateAndNormalizeEmail(input.email);
    const password = validatePasswordStrength(input.password);

    const existing = await this.userRepository.findByEmail(email);
    if (existing) {
      throw new ConflictError('Email address is already registered');
    }

    const passwordHash = await this.passwordHasher.hash(password);

    // Public registration always assigns "user" role; never allow admin self-registration.
    const createdUser = await this.userRepository.create({
      name,
      email,
      passwordHash,
      role: 'user',
    });

    const token = this.tokenService.sign({
      userId: createdUser.id,
      role: createdUser.role,
    });

    return {
      token,
      user: toPublicUser(createdUser),
    };
  }

  async login(input: LoginInput): Promise<AuthResult> {
    if (
      typeof input.email !== 'string' ||
      input.email.trim().length === 0 ||
      typeof input.password !== 'string' ||
      input.password.length === 0
    ) {
      throw new ValidationError('Email and password are required');
    }

    const email = validateAndNormalizeEmail(input.email);
    const user = await this.userRepository.findByEmail(email);

    if (!user) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const passwordMatches = await this.passwordHasher.compare(input.password, user.passwordHash);
    if (!passwordMatches) {
      throw new UnauthorizedError('Invalid email or password');
    }

    const token = this.tokenService.sign({
      userId: user.id,
      role: user.role,
    });

    return {
      token,
      user: toPublicUser(user),
    };
  }
}
