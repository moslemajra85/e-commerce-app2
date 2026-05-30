import type { RequestHandler } from 'express';
import { AuthError } from './auth.service.js';
import { authService } from './auth.controllers.js';

export const requireAuth: RequestHandler = async (req, res, next) => {
  try {
    const authorizationHeader = req.get('authorization');
    const accessToken = authorizationHeader?.startsWith('Bearer ')
      ? authorizationHeader.slice('Bearer '.length)
      : null;

    if (!accessToken) {
      throw new AuthError('Missing bearer token.', 401, 'AUTH_MISSING_TOKEN');
    }

    res.locals.authUser = await authService.getCurrentUser(accessToken);
    next();
  } catch (error) {
    next(error);
  }
};
