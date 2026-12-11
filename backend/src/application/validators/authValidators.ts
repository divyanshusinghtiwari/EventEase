import { ValidationError } from '../../domain/errors/AppErrors';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateAndNormalizeEmail(email: unknown): string {
  if (typeof email !== 'string') {
    throw new ValidationError('Email is required');
  }
  const normalized = email.trim().toLowerCase();
  if (!normalized || !EMAIL_REGEX.test(normalized)) {
    throw new ValidationError('A valid email address is required');
  }
  return normalized;
}

export function validateName(name: unknown): string {
  if (typeof name !== 'string') {
    throw new ValidationError('Name is required');
  }
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 100) {
    throw new ValidationError('Name must be between 2 and 100 characters');
  }
  return trimmed;
}

export function validatePasswordStrength(password: unknown): string {
  if (typeof password !== 'string' || password.length === 0) {
    throw new ValidationError('Password is required');
  }
  if (password.length < 8 || password.length > 128) {
    throw new ValidationError('Password must be between 8 and 128 characters');
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
    throw new ValidationError(
      'Password must contain at least one uppercase letter, one lowercase letter, and one digit',
    );
  }
  return password;
}
