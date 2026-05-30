import { randomUUID } from 'node:crypto';
import { createServer as createHttpServer } from 'node:http';
import request from 'supertest';
import { describe, expect, it } from 'vitest';
import { createServer } from '../../server.js';
import {
  AuthError,
  AuthService,
  type AuthUserStore,
  type CreateAuthUserInput,
} from './auth.service.js';

const canRunSupertest = await canBindLocalServer();

describe('AuthService', () => {
  it('registers a user and returns an access token', async () => {
    const authService = createAuthService();

    const result = await authService.register({
      email: ' Test@Example.com ',
      name: 'Test User',
      password: 'secure-password',
    });

    expect(result.user.email).toBe('test@example.com');
    expect(result.user.name).toBe('Test User');
    expect(result.accessToken).toBeTruthy();

    const payload = authService.verifyAccessToken(result.accessToken);
    expect(payload.sub).toBe(result.user.id);
    expect(payload.email).toBe(result.user.email);
  });

  it('rejects duplicate registrations by normalized email', async () => {
    const authService = createAuthService();

    await authService.register({
      email: 'test@example.com',
      name: 'Test User',
      password: 'secure-password',
    });

    await expect(
      authService.register({
        email: ' TEST@example.com ',
        name: 'Test User',
        password: 'secure-password',
      }),
    ).rejects.toMatchObject({
      code: 'AUTH_EMAIL_EXISTS',
      statusCode: 409,
    });
  });

  it('logs in with valid credentials', async () => {
    const authService = createAuthService();

    await authService.register({
      email: 'test@example.com',
      name: 'Test User',
      password: 'secure-password',
    });

    const result = await authService.login({
      email: 'test@example.com',
      password: 'secure-password',
    });

    expect(result.user.email).toBe('test@example.com');
    expect(result.accessToken).toBeTruthy();
  });

  it('rejects invalid login credentials', async () => {
    const authService = createAuthService();

    await authService.register({
      email: 'test@example.com',
      name: 'Test User',
      password: 'secure-password',
    });

    await expect(
      authService.login({
        email: 'test@example.com',
        password: 'wrong-password',
      }),
    ).rejects.toMatchObject({
      code: 'AUTH_INVALID_CREDENTIALS',
      statusCode: 401,
    });
  });

  it('rejects tampered access tokens', async () => {
    const authService = createAuthService();
    const result = await authService.register({
      email: 'test@example.com',
      name: 'Test User',
      password: 'secure-password',
    });

    const tamperedToken = `${result.accessToken.slice(0, -1)}x`;

    expect(() => authService.verifyAccessToken(tamperedToken)).toThrow(AuthError);
    expect(() => authService.verifyAccessToken(tamperedToken)).toThrow('Invalid access token.');
  });
});

describe.runIf(canRunSupertest)('auth routes', () => {
  it('registers a user through HTTP', async () => {
    const app = createServer({ authService: createAuthService() });

    const response = await request(app).post('/api/auth/register').send({
      email: ' Test@Example.com ',
      name: 'Test User',
      password: 'secure-password',
    });

    expect(response.status).toBe(201);
    expect(response.body.user).toMatchObject({
      email: 'test@example.com',
      name: 'Test User',
    });
    expect(response.body.user.passwordHash).toBeUndefined();
    expect(response.body.accessToken).toEqual(expect.any(String));
  });

  it('rejects invalid registration payloads through HTTP', async () => {
    const app = createServer({ authService: createAuthService() });

    const response = await request(app).post('/api/auth/register').send({
      email: 'not-an-email',
      name: '',
      password: 'short',
    });

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('logs in and reads the current user through HTTP', async () => {
    const app = createServer({ authService: createAuthService() });

    await request(app).post('/api/auth/register').send({
      email: 'test@example.com',
      name: 'Test User',
      password: 'secure-password',
    });

    const loginResponse = await request(app).post('/api/auth/login').send({
      email: 'test@example.com',
      password: 'secure-password',
    });

    expect(loginResponse.status).toBe(200);
    expect(loginResponse.body.accessToken).toEqual(expect.any(String));

    const meResponse = await request(app)
      .get('/api/auth/me')
      .set('authorization', `Bearer ${loginResponse.body.accessToken}`);

    expect(meResponse.status).toBe(200);
    expect(meResponse.body.user).toMatchObject({
      email: 'test@example.com',
      name: 'Test User',
    });
  });

  it('rejects login with invalid credentials through HTTP', async () => {
    const app = createServer({ authService: createAuthService() });

    const response = await request(app).post('/api/auth/login').send({
      email: 'missing@example.com',
      password: 'wrong-password',
    });

    expect(response.status).toBe(401);
    expect(response.body.error.code).toBe('AUTH_INVALID_CREDENTIALS');
  });
});

describe.skipIf(canRunSupertest)('auth routes', () => {
  it('requires local server binding for Supertest', () => {
    expect(canRunSupertest).toBe(false);
  });
});

function createAuthService() {
  return new AuthService({
    userStore: createMemoryAuthUserStore(),
    tokenSecret: 'test-auth-token-secret-with-more-than-32-chars',
  });
}

function createMemoryAuthUserStore(): AuthUserStore {
  const usersById = new Map<string, Awaited<ReturnType<AuthUserStore['createUser']>>>();
  const usersByEmail = new Map<string, Awaited<ReturnType<AuthUserStore['createUser']>>>();

  return {
    async createUser(input: CreateAuthUserInput) {
      const user = {
        id: randomUUID(),
        email: input.email,
        name: input.name,
        passwordHash: input.passwordHash,
        createdAt: new Date(),
      };

      usersById.set(user.id, user);
      usersByEmail.set(user.email, user);

      return user;
    },
    async findUserByEmail(email) {
      return usersByEmail.get(email) ?? null;
    },
    async findUserById(id) {
      return usersById.get(id) ?? null;
    },
  };
}

function canBindLocalServer(): Promise<boolean> {
  return new Promise((resolve) => {
    const server = createHttpServer();

    server.once('error', () => {
      resolve(false);
    });
    server.listen(0, '127.0.0.1', () => {
      server.close(() => {
        resolve(true);
      });
    });
  });
}
