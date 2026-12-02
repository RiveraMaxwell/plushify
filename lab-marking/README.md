# lab-marking

Standalone Marking workspace lab, also mounted at `/lab-marking` inside the Riverify app.
Origin `app/src/features/markings/` is untouched.

## Access

```sh
npm --prefix app run dev
```

Open `http://localhost:5173/lab-marking`, or click **Marking lab** on the dashboard.
The page loads a `test_file` fixture or a saved project, keeps edits in memory, and reads its
components live from `lab-marking/src` (aliased as `@lab-marking` in `app/vite.config.ts`).
It shows two side-by-side panes: the 3D artwork preview (the app's real `Preview`, dynamically
imported to avoid a cycle) and the 2D piece map from `lab-marking/src`.

Proof baseline:

```sh
npm --prefix lab-marking test
npm --prefix app run build
```

Next: `PLAN.md`.
