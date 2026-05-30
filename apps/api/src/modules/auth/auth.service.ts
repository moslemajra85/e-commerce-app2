import { createHmac, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import type pg from 'pg';

const passwordHashConfig = {
  keyLength: 64,
  cost: 16_384,
  blockSize: 8,
  parallelization: 1,
} as const;

const defaultTokenTtlSeconds = 60 * 60;

export type AuthUser = {
  id: string;
  email: string;
  name: string;
  createdAt: Date;
};

type StoredAuthUser = AuthUser & {
  passwordHash: string;
};

export type CreateAuthUserInput = {
  email: string;
  name: string;
  passwordHash: string;
};

export type AuthUserStore = {
  createUser(input: CreateAuthUserInput): Promise<StoredAuthUser>;
  findUserByEmail(email: string): Promise<StoredAuthUser | null>;
  findUserById(id: string): Promise<StoredAuthUser | null>;
};

export type AuthResult = {
  user: AuthUser;
  accessToken: string;
};

export type AccessTokenPayload = {
  sub: string;
  email: string;
  exp: number;
};

export class AuthError extends Error {
  constructor(
    message: string,
    public readonly statusCode: number,
    public readonly code: string,
  ) {
    super(message);
  }
}

type AuthServiceOptions = {
  userStore: AuthUserStore;
  tokenSecret: string;
  tokenTtlSeconds?: number;
};

export class AuthService {
  private readonly userStore: AuthUserStore;
  private readonly tokenSecret: string;
  private readonly tokenTtlSeconds: number;

  constructor(options: AuthServiceOptions) {
    this.userStore = options.userStore;
    this.tokenSecret = options.tokenSecret;
    this.tokenTtlSeconds = options.tokenTtlSeconds ?? defaultTokenTtlSeconds;
  }

  async register(input: { email: string; name: string; password: string }): Promise<AuthResult> {
    const email = normalizeEmail(input.email);
    const existingUser = await this.userStore.findUserByEmail(email);

    if (existingUser) {
      throw new AuthError('An account with this email already exists.', 409, 'AUTH_EMAIL_EXISTS');
    }

    const user = await this.userStore.createUser({
      email,
      name: input.name.trim(),
      passwordHash: await hashPassword(input.password),
    });

    return {
      user: toPublicUser(user),
      accessToken: this.createAccessToken(user),
    };
  }

  async login(input: { email: string; password: string }): Promise<AuthResult> {
    const user = await this.userStore.findUserByEmail(normalizeEmail(input.email));

    if (!user || !(await verifyPassword(input.password, user.passwordHash))) {
      throw new AuthError('Invalid email or password.', 401, 'AUTH_INVALID_CREDENTIALS');
    }

    return {
      user: toPublicUser(user),
      accessToken: this.createAccessToken(user),
    };
  }

  async getCurrentUser(accessToken: string): Promise<AuthUser> {
    const payload = this.verifyAccessToken(accessToken);
    const user = await this.userStore.findUserById(payload.sub);

    if (!user) {
      throw new AuthError('Authenticated user no longer exists.', 401, 'AUTH_USER_NOT_FOUND');
    }

    return toPublicUser(user);
  }

  verifyAccessToken(accessToken: string): AccessTokenPayload {
    const parts = accessToken.split('.');

    if (parts.length !== 3) {
      throw new AuthError('Invalid access token.', 401, 'AUTH_INVALID_TOKEN');
    }

    const [encodedHeader, encodedPayload, signature] = parts;

    if (!encodedHeader || !encodedPayload || !signature) {
      throw new AuthError('Invalid access token.', 401, 'AUTH_INVALID_TOKEN');
    }

    const expectedSignature = signTokenParts(encodedHeader, encodedPayload, this.tokenSecret);

    if (!safeEqual(signature, expectedSignature)) {
      throw new AuthError('Invalid access token.', 401, 'AUTH_INVALID_TOKEN');
    }

    const payload = parseTokenPayload(encodedPayload);

    if (payload.exp <= Math.floor(Date.now() / 1000)) {
      throw new AuthError('Access token has expired.', 401, 'AUTH_TOKEN_EXPIRED');
    }

    return payload;
  }

  private createAccessToken(user: AuthUser): string {
    const encodedHeader = base64UrlEncode(
      JSON.stringify({
        alg: 'HS256',
        typ: 'JWT',
      }),
    );
    const encodedPayload = base64UrlEncode(
      JSON.stringify({
        sub: user.id,
        email: user.email,
        exp: Math.floor(Date.now() / 1000) + this.tokenTtlSeconds,
      }),
    );
    const signature = signTokenParts(encodedHeader, encodedPayload, this.tokenSecret);

    return `${encodedHeader}.${encodedPayload}.${signature}`;
  }
}

export function createPgAuthUserStore(pool: pg.Pool): AuthUserStore {
  let ready: Promise<void> | null = null;

  async function ensureReady() {
    ready ??= pool
      .query(
        `
      CREATE TABLE IF NOT EXISTS auth_users (
        id uuid PRIMARY KEY,
        email text NOT NULL UNIQUE,
        name text NOT NULL,
        password_hash text NOT NULL,
        created_at timestamptz NOT NULL DEFAULT now()
      )
    `,
      )
      .then(() => undefined);

    return ready;
  }

  return {
    async createUser(input) {
      await ensureReady();

      const result = await pool
        .query<AuthUserRow>(
          `
            INSERT INTO auth_users (id, email, name, password_hash)
            VALUES ($1, $2, $3, $4)
            RETURNING id, email, name, password_hash, created_at
          `,
          [randomUUID(), input.email, input.name, input.passwordHash],
        )
        .catch((error: unknown) => {
          if (isPgUniqueViolation(error)) {
            throw new AuthError(
              'An account with this email already exists.',
              409,
              'AUTH_EMAIL_EXISTS',
            );
          }

          throw error;
        });

      const row = result.rows[0];

      if (!row) {
        throw new Error('Failed to create auth user.');
      }

      return fromAuthUserRow(row);
    },
    async findUserByEmail(email) {
      await ensureReady();

      const result = await pool.query<AuthUserRow>(
        `
          SELECT id, email, name, password_hash, created_at
          FROM auth_users
          WHERE email = $1
        `,
        [email],
      );

      return result.rows[0] ? fromAuthUserRow(result.rows[0]) : null;
    },
    async findUserById(id) {
      await ensureReady();

      const result = await pool.query<AuthUserRow>(
        `
          SELECT id, email, name, password_hash, created_at
          FROM auth_users
          WHERE id = $1
        `,
        [id],
      );

      return result.rows[0] ? fromAuthUserRow(result.rows[0]) : null;
    },
  };
}

type AuthUserRow = {
  id: string;
  email: string;
  name: string;
  password_hash: string;
  created_at: Date;
};

function fromAuthUserRow(row: AuthUserRow): StoredAuthUser {
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    passwordHash: row.password_hash,
    createdAt: row.created_at,
  };
}

async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16).toString('base64url');
  const key = await scryptAsync(password, salt, passwordHashConfig.keyLength, {
    N: passwordHashConfig.cost,
    r: passwordHashConfig.blockSize,
    p: passwordHashConfig.parallelization,
  });

  return [
    'scrypt',
    passwordHashConfig.cost,
    passwordHashConfig.blockSize,
    passwordHashConfig.parallelization,
    salt,
    key.toString('base64url'),
  ].join('$');
}

async function verifyPassword(password: string, passwordHash: string): Promise<boolean> {
  const [algorithm, cost, blockSize, parallelization, salt, expectedHash] = passwordHash.split('$');

  if (algorithm !== 'scrypt' || !cost || !blockSize || !parallelization || !salt || !expectedHash) {
    return false;
  }

  const actualKey = await scryptAsync(password, salt, passwordHashConfig.keyLength, {
    N: Number(cost),
    r: Number(blockSize),
    p: Number(parallelization),
  });
  const expectedKey = Buffer.from(expectedHash, 'base64url');

  return actualKey.length === expectedKey.length && timingSafeEqual(actualKey, expectedKey);
}

function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

function toPublicUser(user: StoredAuthUser): AuthUser {
  return {
    id: user.id,
    email: user.email,
    name: user.name,
    createdAt: user.createdAt,
  };
}

function signTokenParts(encodedHeader: string, encodedPayload: string, secret: string): string {
  return createHmac('sha256', secret)
    .update(`${encodedHeader}.${encodedPayload}`)
    .digest('base64url');
}

function parseTokenPayload(encodedPayload: string): AccessTokenPayload {
  try {
    const payload = JSON.parse(
      Buffer.from(encodedPayload, 'base64url').toString('utf8'),
    ) as Partial<AccessTokenPayload>;

    if (
      typeof payload.sub !== 'string' ||
      typeof payload.email !== 'string' ||
      typeof payload.exp !== 'number'
    ) {
      throw new Error('Invalid token payload.');
    }

    return {
      sub: payload.sub,
      email: payload.email,
      exp: payload.exp,
    };
  } catch {
    throw new AuthError('Invalid access token.', 401, 'AUTH_INVALID_TOKEN');
  }
}

function base64UrlEncode(value: string): string {
  return Buffer.from(value).toString('base64url');
}

function safeEqual(left: string, right: string): boolean {
  const leftBuffer = Buffer.from(left);
  const rightBuffer = Buffer.from(right);

  return leftBuffer.length === rightBuffer.length && timingSafeEqual(leftBuffer, rightBuffer);
}

function scryptAsync(
  password: string,
  salt: string,
  keyLength: number,
  options: { N: number; r: number; p: number },
): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    scrypt(password, salt, keyLength, options, (error, derivedKey) => {
      if (error) {
        reject(error);
        return;
      }

      resolve(derivedKey);
    });
  });
}

function isPgUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505';
}
