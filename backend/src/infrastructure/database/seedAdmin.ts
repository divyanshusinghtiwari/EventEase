import { PublicUser, toPublicUser } from '../../domain/entities/User';
import { ConflictError } from '../../domain/errors/AppErrors';
import {
  validateAndNormalizeEmail,
  validateName,
  validatePasswordStrength,
} from '../../application/validators/authValidators';
import { BcryptPasswordHasher } from '../security/BcryptPasswordHasher';
import { MongoUserRepository } from './MongoUserRepository';

export interface SeedAdminInput {
  name: string;
  email: string;
  password: string;
}

function resolveSeedInputFromEnv(): SeedAdminInput {
  const name = process.env.ADMIN_NAME?.trim();
  const email = process.env.ADMIN_EMAIL?.trim();
  const password = process.env.ADMIN_PASSWORD;

  if (!name || !email || !password) {
    throw new Error(
      'ADMIN_NAME, ADMIN_EMAIL, and ADMIN_PASSWORD environment variables are required to seed an admin',
    );
  }

  return { name, email, password };
}

export async function seedAdmin(input?: SeedAdminInput): Promise<PublicUser> {
  const rawInput = input ?? resolveSeedInputFromEnv();
  const name = validateName(rawInput.name);
  const email = validateAndNormalizeEmail(rawInput.email);
  const password = validatePasswordStrength(rawInput.password);

  const userRepository = new MongoUserRepository();
  const existing = await userRepository.findByEmail(email);

  if (existing) {
    if (existing.role === 'admin') {
      return toPublicUser(existing);
    }
    throw new ConflictError('Cannot promote an existing standard user via seedAdmin');
  }

  const passwordHasher = new BcryptPasswordHasher();
  const passwordHash = await passwordHasher.hash(password);

  const created = await userRepository.create({
    name,
    email,
    passwordHash,
    role: 'admin',
  });

  return toPublicUser(created);
}
