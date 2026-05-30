import { Router, type Router as ExpressRouter } from 'express';
import { authService, createAuthControllers } from './auth.controllers.js';
import type { AuthService } from './auth.service.js';

export function createAuthRouter(service: AuthService = authService): ExpressRouter {
  const authRouter: ExpressRouter = Router();
  const { loginController, meController, registerController } = createAuthControllers(service);

  authRouter.post('/register', registerController);
  authRouter.post('/login', loginController);
  authRouter.get('/me', meController);

  return authRouter;
}

export const authRouter: ExpressRouter = createAuthRouter();
