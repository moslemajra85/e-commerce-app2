import type { RequestHandler } from 'express';
import { env } from '../../config/env.js';
import { db } from '../../shared/db/pool.js';
import { AuthError, AuthService, createPgAuthUserStore } from './auth.service.js';
import { loginSchema, registerSchema } from './auth.schema.js';

export const authService = new AuthService({
  userStore: createPgAuthUserStore(db),
  tokenSecret: env.AUTH_TOKEN_SECRET,
});

type AuthControllers = {
  loginController: RequestHandler;
  meController: RequestHandler;
  registerController: RequestHandler;
};

export function createAuthControllers(service: AuthService): AuthControllers {
  const registerController: RequestHandler = async (req, res, next) => {
    try {
      const input = registerSchema.parse(req.body);
      const result = await service.register(input);

      res.status(201).json(result);
    } catch (error) {
      next(error);
    }
  };

  const loginController: RequestHandler = async (req, res, next) => {
    try {
      const input = loginSchema.parse(req.body);
      const result = await service.login(input);

      res.status(200).json(result);
    } catch (error) {
      next(error);
    }
  };

  const meController: RequestHandler = async (req, res, next) => {
    try {
      const authorizationHeader = req.get('authorization');
      const accessToken = authorizationHeader?.startsWith('Bearer ')
        ? authorizationHeader.slice('Bearer '.length)
        : null;

      if (!accessToken) {
        throw new AuthError('Missing bearer token.', 401, 'AUTH_MISSING_TOKEN');
      }

      const user = await service.getCurrentUser(accessToken);

      res.status(200).json({ user });
    } catch (error) {
      next(error);
    }
  };

  return {
    loginController,
    meController,
    registerController,
  };
}

const defaultAuthControllers = createAuthControllers(authService);

export const loginController: RequestHandler = defaultAuthControllers.loginController;
export const meController: RequestHandler = defaultAuthControllers.meController;
export const registerController: RequestHandler = defaultAuthControllers.registerController;
