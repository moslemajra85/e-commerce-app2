import cors from 'cors';
import express, { type Express } from 'express';
import helmet from 'helmet';
import { registerModules, type ModuleDependencies } from './modules/index.js';
import { errorHandler } from './shared/middleware/error-handler.js';

export function createServer(dependencies: ModuleDependencies = {}): Express {
  const app = express();

  app.use(helmet());
  app.use(cors());
  app.use(express.json());

  app.get('/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  registerModules(app, dependencies);

  app.use(errorHandler);

  return app;
}
