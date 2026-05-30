import type { Express } from 'express';
import { catalogRouter } from './routes.js';

export function registerCatalogModule(app: Express) {
  app.use('/api/catalog', catalogRouter);
}
