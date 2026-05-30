import type { Express } from 'express';
import { createAuthRouter } from './auth/auth.routes.js';
import type { AuthService } from './auth/auth.service.js';
import { registerCatalogModule } from './catalog/module.js';

export type ModuleDependencies = {
  authService?: AuthService;
};

export function registerModules(app: Express, dependencies: ModuleDependencies = {}) {
  app.use('/api/auth', createAuthRouter(dependencies.authService));
  registerCatalogModule(app);
}
