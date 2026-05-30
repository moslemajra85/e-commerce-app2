import 'dotenv/config';
import { z } from 'zod';

const envSchema = z.object({
  AUTH_TOKEN_SECRET: z.string().min(32).optional(),
  DATABASE_URL: z.string().url(),
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().positive().default(4000),
});

const parsedEnv = envSchema.parse(process.env);

if (parsedEnv.NODE_ENV === 'production' && !parsedEnv.AUTH_TOKEN_SECRET) {
  throw new Error('AUTH_TOKEN_SECRET is required in production.');
}

export const env = {
  ...parsedEnv,
  AUTH_TOKEN_SECRET: parsedEnv.AUTH_TOKEN_SECRET ?? 'development-only-auth-token-secret-change-me',
};
