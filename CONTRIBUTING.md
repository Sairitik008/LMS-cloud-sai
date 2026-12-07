# Contributing to LMS Cloud Sai

Thank you for your interest in contributing to **LMS Cloud Sai**! This guide covers local setup, branching conventions, and quality checks.

---

## Prerequisites

- **Node.js** v20.x or higher
- **npm** v10.x or higher
- **MongoDB** (local instance or a personal MongoDB Atlas sandbox — never use production credentials)

---

## Local Setup

The examples below use bash-style command chaining. In Windows PowerShell 5.1,
run chained commands on separate lines and use `Copy-Item` to copy environment
templates (for example, `Copy-Item .env.example .env`).

1. **Clone and install server dependencies** (use `--legacy-peer-deps` for `multer-storage-cloudinary`):
   ```bash
   cd server
   npm install --legacy-peer-deps
   cp .env.example .env
   ```
2. **Install client dependencies:**
   ```bash
   cd ../client
   npm install
   cp .env.example .env.local
   ```
3. **Start development servers** (from repo root or separate terminals):
   ```bash
   # Server (port 5000)
   cd server && npm run dev

   # Client (port 5173)
   cd client && npm run dev
   ```

---

## Branch & Pull Request Workflow

- **Never push directly to `main` or `develop`.**
- Create a short-lived feature branch from `develop`:
  ```bash
  git checkout develop
  git pull origin develop
  git checkout -b type/short-description
  ```
- Follow Conventional Commits (`feat(scope): ...`, `fix(scope): ...`, `docs(scope): ...`, `test(scope): ...`, `chore(scope): ...`).
- Open your Pull Request targeting **`develop`**.

---

## Required Pre-Merge Checks

Before opening or merging a PR, verify all checks pass locally:

```bash
# 1. Backend unit & integration tests (run from the repository root)
npm test

# 2. Frontend lint
npm --prefix client run lint

# 3. Frontend unit tests
npm --prefix client test

# 4. Frontend production build
npm --prefix client run build
```

The backend tests use Node's built-in test runner and require a test MongoDB
instance (`MONGO_URI_TEST`, or the local default `mongodb://127.0.0.1:27017/lms_test`)
for integration coverage. Utility and schema-validation unit tests are
database-independent. Keep those focused tests alongside the helper they cover
in `server/tests/` or `client/src/tests/`. Follow the repository's `.editorconfig`
for indentation, line endings, and trailing whitespace.

---

## Security & Privacy

- Never commit `.env` files, API keys, JWT secrets, or production database URIs.
- Do not run automated scanners or load tests against the live production deployment. See [SECURITY.md](SECURITY.md) for responsible disclosure.

