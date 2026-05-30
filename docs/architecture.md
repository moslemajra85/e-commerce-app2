# Architecture

## Goal

Build an e-commerce system that starts simple but keeps clear module boundaries so it can
grow without becoming a tightly coupled codebase.

## Monorepo Layout

```mermaid
flowchart TD
  Web[apps/web React app] --> Api[apps/api Express API]
  Web --> Types[packages/types]
  Web --> UI[packages/ui]
  Api --> Types
  Api --> Db[(PostgreSQL)]
  Api --> Modules[API business modules]
  Modules --> Shared[API shared infrastructure]
```

`apps/web` contains the customer/admin frontend.
`apps/api` contains the backend HTTP API and business modules.
`packages/types` contains shared DTOs and contracts that are safe to use from both frontend and backend.
`packages/ui` contains reusable UI components.
`apps/api/src/shared` contains technical infrastructure, not business rules.

## Backend Module Boundary

Each module should be responsible for one business capability. For example, `catalog`
should own product/category behavior, while `orders` should own order lifecycle behavior.

Recommended module shape:

```text
module-name/
  module.ts      public module registration
  routes.ts      HTTP routes
  service.ts     use cases/application logic
  repository.ts  database access
  types.ts       module-local types
```

Modules should communicate through explicit service interfaces or events, not by directly
reaching into another module's database queries.
