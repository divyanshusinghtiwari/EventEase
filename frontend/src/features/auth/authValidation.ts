const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateLoginInputs(email: string, password: string): string | null {
  const normalizedEmail = email.trim().toLowerCase();
  if (!normalizedEmail || !EMAIL_REGEX.test(normalizedEmail)) {
    return 'Please enter a valid email address.';
  }
  if (!password) {
    return 'Password is required.';
  }
  return null;
}

export function validateRegisterInputs(
  name: string,
  email: string,
  password: string,
): string | null {
  const trimmedName = name.trim();
  if (trimmedName.length < 2 || trimmedName.length > 100) {
    return 'Name must be between 2 and 100 characters.';
  }
  const emailAndPasswordErr = validateLoginInputs(email, password);
  if (emailAndPasswordErr) {
    return emailAndPasswordErr;
  }
  if (password.length < 8 || password.length > 128) {
    return 'Password must be between 8 and 128 characters.';
  }
  if (!/[A-Z]/.test(password) || !/[a-z]/.test(password) || !/[0-9]/.test(password)) {
    return 'Password must include an uppercase letter, lowercase letter, and a number.';
  }
  return null;
}
