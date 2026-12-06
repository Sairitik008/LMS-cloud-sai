# Security Policy

## Supported Versions

Security updates and patches are actively maintained on the following branches of **LMS Cloud Sai**:

| Branch / Release | Supported | Notes |
| :--- | :---: | :--- |
| `main` (Production v1.2.x) | ✅ | Live production release (Vercel + Render) |
| `develop` (Integration) | ✅ | Pre-release non-runtime & test integration branch |
| Legacy `< v1.0` | ❌ | No longer maintained |

---

## Reporting a Vulnerability

We take the security of **LMS Cloud Sai** seriously. If you discover a security vulnerability, please report it responsibly **without** disclosing it publicly in an issue or pull request.

### How to Report
1. **GitHub Private Vulnerability Reporting (Preferred):**  
   Use the **Security → Advisories → Report a vulnerability** tab on [`Sairitik008/LMS-cloud-sai`](https://github.com/Sairitik008/LMS-cloud-sai/security/advisories).
2. **Direct Maintainer Contact:**  
   If private advisories are unavailable, contact the maintainer privately through GitHub to request a secure reporting channel. Do not open a public issue or pull request about the vulnerability, and do not send sensitive details until a private channel is established.

### What to Include
- Affected component or endpoint (e.g., `server/controllers/...`, `client/src/...`)
- Clear description of the vulnerability and potential impact
- Minimal steps to reproduce locally (against a local MongoDB instance)

---

## Scope & Responsible Testing Guidelines

- **Do NOT test against live production URLs** (`https://lms-cloud-sai.vercel.app` or `https://lms-cloud-sai.onrender.com`), production MongoDB Atlas data, or real user accounts.
- Please verify any findings against a local development environment (`npm run dev` + local MongoDB).
- Never attempt brute-force, denial-of-service, or automated scanning against free-tier cloud infrastructure.

---

## Response Timeline

- **Acknowledgment:** Within 48 hours of receipt
- **Triage & Assessment:** Within 5 business days
- **Fix & Disclosure:** Coordinated fix on `develop` / `main` followed by advisory publication

For a record of completed security audits and remediations, see [docs/security-audit.md](docs/security-audit.md).
