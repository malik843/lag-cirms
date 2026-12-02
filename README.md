# React + TypeScript + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the ESLint configuration

If you are developing a production application, we recommend updating the configuration to enable type-aware lint rules:

```js
export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...

      // Remove tseslint.configs.recommended and replace with this
      tseslint.configs.recommendedTypeChecked,
      // Alternatively, use this for stricter rules
      tseslint.configs.strictTypeChecked,
      // Optionally, add this for stylistic rules
      tseslint.configs.stylisticTypeChecked,

      // Other configs...
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```

You can also install [eslint-plugin-react-x](https://npmx.dev/package/eslint-plugin-react-x) and [eslint-plugin-react-dom](https://npmx.dev/package/eslint-plugin-react-dom) for React-specific lint rules:

```js
// eslint.config.js
import reactX from 'eslint-plugin-react-x'
import reactDom from 'eslint-plugin-react-dom'

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      // Other configs...
      // Enable lint rules for React
      reactX.configs['recommended-typescript'],
      // Enable lint rules for React DOM
      reactDom.configs.recommended,
    ],
    languageOptions: {
      parserOptions: {
        project: ['./tsconfig.node.json', './tsconfig.app.json'],
        tsconfigRootDir: import.meta.dirname,
      },
      // other options...
    },
  },
])

```

## Run locally

1. Copy `server/.env.example` to `server/.env` and set `MONGODB_URI`, `LAG_API_KEY`, `JWT_SECRET` (minimum 32 characters), and `DEMO_USER_PASSWORD` (minimum 8 characters):
   ```bash
   cp server/.env.example server/.env
   ```
2. Install dependencies in root, `server`, and `client`:
   ```bash
   npm install
   npm --prefix server install
   npm --prefix client install
   ```
   *(Or run `npm run install:all` from the repository root.)*
3. Seed the synthetic demo case records and fictional officer accounts into MongoDB:
   ```bash
   cd server
   npm run seed
   npm run seed:users
   ```
   *(Optional: verify LagID sandbox connectivity with `npm run smoke` inside `server`.)*
4. Start both the backend (`http://localhost:4000`) and frontend (`http://localhost:5173`) from the repository root:
   ```bash
   npm run dev
   ```
5. With the server running, run the end-to-end API and audit verification checks from `server` (or from the repository root):
   ```bash
   cd server
   npm run check:api
   npm run audit:verify
   ```
   Local-only tamper demonstration commands (run from `server`, or from the repository root via `npm run audit:tamper -- ...`):
   ```bash
   npm run audit:tamper -- --seq <n> --yes
   npm run audit:tamper -- --restore
   ```

## Demo accounts

All fictional demo accounts share whatever password `DEMO_USER_PASSWORD` is set to in `server/.env`:

| Username | Display name | Division | Role |
| :--- | :--- | :--- | :--- |
| `officer.ikeja` | Officer Adeyemi | Ikeja Division | `officer` |
| `officer.yaba` | Officer Eze | Yaba Division | `officer` |
| `officer.lekki` | Officer Bello | Lekki Division | `officer` |
| `supervisor.yaba` | Supervisor Okon | Yaba Division | `supervisor` |

## Demo test IDs

| Scenario | LagIDs |
| :--- | :--- |
| Verified with cross-division cases | `LAG100001` (3 cases), `LAG100023` (2), `LAG100021` (2), `LAG100002` (2) |
| Verified single case | `LAG100003`, `LAG100022`, `LAG100027` |
| Unverified (acknowledgement required) | `LAG100005`, `LAG100015`, `LAG100025` |
| Verified, no linked records | `LAG100004`, `LAG100024` |
| Does not exist (`404`) | `LAG100010`, `LAG100020` |

## Demo script (about 3 minutes)

1. Sign in as `officer.yaba`.
2. Search `LAG100001` with a purpose, confirm the identity, and show the 3 cases across 3 divisions along with the combined timeline.
3. Click **New search** and search `LAG100005` to show the **Identity not confirmed** acknowledgement gate.
4. Return to `LAG100001` records and click **Request handover** on the Ikeja Division case (`SYN-IKJ-2026-0001`), enter a reason (10–300 characters), and submit.
5. Open **My requests** in the navigation bar to show the submitted handover request.
6. Sign out, sign in as `supervisor.yaba`, open **Audit**, review the activity entries across officers, and press **Verify chain** (reports valid).
7. In a terminal, run `npm run audit:tamper -- --seq <n> --yes` (using an existing entry `#` from the table), press **Verify chain** again to show the chain broken at entry `#<n>`, then run `npm run audit:tamper -- --restore` and press **Verify chain** once more to confirm integrity is restored (valid).
