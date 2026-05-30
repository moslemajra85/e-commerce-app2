import { Button } from '@ecommerce/ui';

export function App() {
  return (
    <main className="shell">
      <section className="intro">
        <p className="eyebrow">E-commerce platform</p>
        <h1>Modular monolith foundation</h1>
        <p>
          The app is split into focused workspaces for the web client, API, and shared
          packages.
        </p>
        <Button>Foundation ready</Button>
      </section>
    </main>
  );
}
