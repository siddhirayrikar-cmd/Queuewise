const { z } = require('zod');

const COMMON_PASSWORDS = new Set([
  'password123',
  'password1234',
  'password123!',
  '1234567890',
  '123456789012',
  'qwerty1234',
  'qwerty12345',
  'admin12345',
  'welcome123',
  'letmein123',
  'iloveyou123',
  'passw0rd123',
  'queuewise123',
]);

function validatePassword(password) {
  const errors = [];
  if (typeof password !== 'string' || password.length < 10) {
    errors.push('Password must be at least 10 characters long.');
  } else {
    if (!/[A-Za-z]/.test(password)) {
      errors.push('Password must contain at least one letter.');
    }
    if (!/[0-9]/.test(password)) {
      errors.push('Password must contain at least one digit.');
    }
    if (COMMON_PASSWORDS.has(password.toLowerCase())) {
      errors.push('Password is too common. Please choose a stronger password.');
    }
  }
  return { valid: errors.length === 0, errors };
}

function formatZodErrors(zodError) {
  const fieldErrors = {};
  for (const issue of zodError.issues) {
    const key = issue.path.length > 0 ? issue.path.join('.') : '_root';
    if (!fieldErrors[key]) {
      fieldErrors[key] = [];
    }
    fieldErrors[key].push(issue.message);
  }
  return fieldErrors;
}

function parseBody(schema, body) {
  const result = schema.safeParse(body);
  if (!result.success) {
    const errors = formatZodErrors(result.error);
    const firstMsg = result.error.issues[0]?.message || 'Validation failed.';
    return { success: false, message: firstMsg, errors };
  }
  return { success: true, data: result.data };
}

const registerSchema = z.object({
  name: z.string({ required_error: 'Name is required.' }).trim().min(1, 'Name is required.').max(100),
  email: z.string({ required_error: 'Email is required.' }).trim().email('Valid email is required.'),
  password: z.string({ required_error: 'Password is required.' }),
});

const loginSchema = z.object({
  email: z.string({ required_error: 'Email is required.' }).trim().email('Valid email is required.'),
  password: z.string({ required_error: 'Password is required.' }).min(1, 'Password is required.'),
});

const createManagedUserSchema = z.object({
  name: z.string({ required_error: 'Name is required.' }).trim().min(1, 'Name is required.').max(100),
  email: z.string({ required_error: 'Email is required.' }).trim().email('Valid email is required.'),
  password: z.string({ required_error: 'Password is required.' }),
  role: z.enum(['PUBLIC_USER', 'STAFF', 'ORGANIZATION_ADMIN', 'SUPER_ADMIN']).optional(),
  organizationId: z.string().nullable().optional(),
  officeId: z.string().nullable().optional(),
  departmentId: z.string().nullable().optional(),
});

module.exports = {
  COMMON_PASSWORDS,
  validatePassword,
  parseBody,
  registerSchema,
  loginSchema,
  createManagedUserSchema,
};
