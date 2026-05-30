import { Router, type Router as ExpressRouter } from 'express';

export const catalogRouter: ExpressRouter = Router();

catalogRouter.get('/health', (_req, res) => {
  res.status(200).json({ module: 'catalog', status: 'ok' });
});
