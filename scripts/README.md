# Utility & Manual Verification Scripts

This directory contains standalone manual verification scripts for testing local LMS API flows against a running development server (`http://localhost:5000/api`).

> **Note:** Always run these scripts against a **local** backend and database — never against production URLs.

| Script | Purpose | Usage |
| :--- | :--- | :--- |
| `test-gamified.js` | Exercises full 4-step student registration payload (bio, skills, hobbies, social links) | `node scripts/test-gamified.js` |
| `test-profile-update.js` | Exercises authenticated `PUT /api/auth/me` multipart profile update flow | `node scripts/test-profile-update.js` |

### Environment Overrides
- `API_URL` (default: `http://localhost:5000/api`)
- `TEST_USER_PASSWORD` / `TEST_STUDENT_EMAIL` / `TEST_STUDENT_PASSWORD`

