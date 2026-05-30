# E-commerce Monorepo

This repository is a TypeScript modular monolith split into workspace packages.

## Structure

```text
apps/
  api/      Express API and backend modules
  web/      React frontend
packages/
  config/   Shared tooling/config helpers
  types/    Shared cross-application TypeScript types
  ui/       Shared React UI components
docs/       Architecture notes and decisions
infra/      Local infrastructure files
```

## Commands

```bash
pnpm install
pnpm dev
pnpm typecheck
pnpm lint
pnpm build
```

## Architecture Direction

The backend is organized as a modular monolith. Each business area lives under
`apps/api/src/modules/*` and owns its domain logic, routes, services, and data access.
Shared technical concerns such as database access, error handling, and middleware live
under `apps/api/src/shared`.
