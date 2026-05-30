import type { Express } from 'express';
import { registerCatalogModule } from './catalog/module.js';

export function registerModules(app: Express) {
  registerCatalogModule(app);
}
