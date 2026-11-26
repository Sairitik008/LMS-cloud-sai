# LMS Cloud Sai — Security Audit & Threat Model

> **Status:** Issues Marked in Source Code Files  
> **Methodology:** Chunk-by-Chunk Defensive Static Source Code Audit, Threat Modeling & Defensive Review  
> **Audited Chunks:** Authentication & Token Lifecycle, Academic Integrity, Input Validation & Sanitization, Network Security & CORS, Upload Security, RBAC / IDOR Protection.

---

## 1. Executive Summary & Findings Matrix

| Finding ID | Chunk / Domain | Severity | Affected File(s) | Status | Summary |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **SEC-1.1** | Chunk 1: Auth & Session | **Medium** | `server/controllers/authController.js` | ⚠️ Marked in code | Password update does not require verification of current password. |
| **SEC-1.2** | Chunk 1: Auth & Session | **Medium** | `server/middleware/authMiddleware.js` | ⚠️ Marked in code | Active JWTs remain valid for 30 days after password change (no revocation check). |
| **SEC-1.3** | Chunk 1: Auth & Session | **Low** | `client/src/services/api.js` | ⚠️ Marked in code | JWT stored in browser `localStorage` rather than partitioned HttpOnly cookie. |
| **SEC-2.1** | Chunk 2: Academic Integrity | **High** | `server/controllers/mockTestController.js` | ⚠️ Marked in code | `questions.explanation` is unmasked in `GET /api/tests/:id`, leaking answers. |
| **SEC-2.2** | Chunk 2: Academic Integrity | **Medium** | `server/routes/resultRoutes.js` | ⚠️ Marked in code | `POST /api/results` lacks an assessment-specific rate limiter. |
| **SEC-3.1** | Chunk 3: Input Validation | **Low** | `server/validators/schemas.js` | ⚠️ Marked in code | `socialLinks` accept arbitrary strings without enforcing `http://` / `https://`. |
| **SEC-4.1** | Chunk 4: Network & CORS | **Medium** | `server/server.js` | ⚠️ Marked in code | CORS regex matches arbitrary `lms-cloud-sai-*.vercel.app` subdomains. |
| **SEC-4.2** | Chunk 4: Network & CORS | **Low** | `server/server.js` | ⚠️ Marked in code | `/api/health` exposes Node process uptime and database ping latency publicly. |
| **SEC-4.3** | Chunk 4: Network & CORS | **Low** | `server/middleware/rateLimitMiddleware.js` | ⚠️ Marked in code | In-memory `Map` storage does not sync rate-limit counters across multi-instance clusters. |

---

## 2. Chunk-by-Chunk Detailed Analysis

### Chunk 1: Authentication & Token Lifecycle

#### Issue SEC-1.1: Missing Current Password Verification on Password Change
- **Location:** [server/controllers/authController.js](file:///e:/DEVELOPMENT/projects/lms/server/controllers/authController.js#L158-L165)
- **Severity:** Medium
- **Mechanics:**  
  When an authenticated user invokes `PUT /api/auth/me`, the endpoint accepts `req.body.password` directly and hashes it into MongoDB. It does not require `req.body.currentPassword`. If an attacker gains access to a valid JWT (via XSS, network sniffing on unencrypted Wi-Fi, or an unattended workstation session), they can immediately lock out the legitimate account owner by setting a new password without knowing the original one.
- **Recommended Defensive Remediation:**  
  Require `currentPassword` in `updateProfileSchema` whenever `password` is provided, and verify `await user.matchPassword(currentPassword)` before applying the new password.

#### Issue SEC-1.2: Lack of Token Invalidation / Revocation Checking
- **Location:** [server/middleware/authMiddleware.js](file:///e:/DEVELOPMENT/projects/lms/server/middleware/authMiddleware.js#L20-L28)
- **Severity:** Medium
- **Mechanics:**  
  JWT tokens are stateless and signed with a 30-day expiration window. `authMiddleware.js` verifies the cryptographic signature and checks that the user exists in MongoDB, but does not compare the token issuance timestamp (`decoded.iat`) against a `passwordChangedAt` timestamp or a `tokenVersion` counter on the `User` document. If a user changes their password or an administrator terminates an active session, previously issued tokens remain fully valid until the 30-day expiry.
- **Recommended Defensive Remediation:**  
  Add `passwordChangedAt: { type: Date }` to `User.js`. In `authMiddleware.js`, reject the token with HTTP 401 if `user.passwordChangedAt && (user.passwordChangedAt.getTime() / 1000 > decoded.iat)`.

#### Issue SEC-1.3: Plaintext JWT Token Storage in Browser `localStorage`
- **Location:** [client/src/services/api.js](file:///e:/DEVELOPMENT/projects/lms/client/src/services/api.js#L17-L22)
- **Severity:** Low
- **Mechanics:**  
  The frontend stores the JWT in `localStorage.getItem('userInfo')`. Any JavaScript executing within the same origin (including third-party analytics scripts or DOM injection vectors) can read `localStorage` and exfiltrate the authentication token.
- **Recommended Defensive Remediation:**  
  Migrate to partitioned `HttpOnly; Secure; SameSite=Lax` cookies with a CSRF anti-forgery token, or retain tokens solely in memory accompanied by short-lived refresh token rotation.

---

### Chunk 2: Academic Integrity & Assessment Leakage

#### Issue SEC-2.1: Explanation Leakage in Student Mock Test Endpoints
- **Location:** [server/controllers/mockTestController.js](file:///e:/DEVELOPMENT/projects/lms/server/controllers/mockTestController.js#L24-L35) & [L53-L64](file:///e:/DEVELOPMENT/projects/lms/server/controllers/mockTestController.js#L53-L64)
- **Severity:** High (Academic Integrity)
- **Mechanics:**  
  In `getTests` (list) and `getTestById` (single test view), the query projects `-questions.correctAnswer` to mask official answers for students. However, `questions.explanation` is **not** masked. In practical educational platforms, instructors frequently write answers inside the explanation (e.g. *"Option B is correct because Dijkstra's algorithm uses a min-priority queue..."*). Any student can open their browser's Developer Tools Network tab, inspect the JSON response for the test, and read all solutions before beginning or submitting the exam.
- **Recommended Defensive Remediation:**  
  Update both projections to mask both fields:  
  `query.select('-questions.correctAnswer -questions.explanation')`.  
  Only reveal `explanation` upon grading inside `GET /api/results/:id`.

#### Issue SEC-2.2: Unthrottled Assessment Result Submission Endpoint
- **Location:** [server/routes/resultRoutes.js](file:///e:/DEVELOPMENT/projects/lms/server/routes/resultRoutes.js#L15-L20)
- **Severity:** Medium
- **Mechanics:**  
  `POST /api/results` is subject only to the general authenticated user rate limit (1,200 requests per 15 minutes). An automated script can rapidly submit thousands of simulated results, degrading database performance and manipulating public leaderboard rankings (`/api/results/leaderboard`).
- **Recommended Defensive Remediation:**  
  Introduce an assessment submission limiter (e.g., maximum 20 to 30 test submissions per 15 minutes per user account).

---

### Chunk 3: Input Validation, Schema Sanitization & Injection Defense

#### Issue SEC-3.1: Unrestricted Protocol Schemes in User Social Links
- **Location:** [server/validators/schemas.js](file:///e:/DEVELOPMENT/projects/lms/server/validators/schemas.js#L95-L105)
- **Severity:** Low
- **Mechanics:**  
  `registerSchema` and `updateProfileSchema` validate `socialLinks.github`, `hackerrank`, and `linkedin` using `z.string().max(200).optional()`. They do not validate the protocol scheme. If an attacker inputs `javascript:alert(document.cookie)` or `javascript:window.location=...` and this link is rendered anywhere in client-side JSX as `<a href={user.socialLinks.github}>`, clicking the link will execute JavaScript in the victim's session context.
- **Recommended Defensive Remediation:**  
  Enforce URI scheme validation via regex (`/^(https?:\/\/|\/)/i`) or reuse `safeMediaUrlSchema` for all social link properties.

#### Verified Secure Components in Chunk 3:
- **NoSQL Injection Defense:** `sanitizeNoSql` middleware recursively cleans all keys matching `$` and `.`.
- **Prototype Pollution Defense:** Request bodies containing `__proto__`, `constructor`, or `prototype` keys are immediately rejected with HTTP 400.
- **XSS Sanitization:** `client/src/pages/student/Courses.jsx` and `client/src/pages/student/Tutorials.jsx` strictly pass HTML through `DOMPurify.sanitize(...)` before rendering via `dangerouslySetInnerHTML`.

---

### Chunk 4: Network Security, CORS Configuration & Operational Telemetry

#### Issue SEC-4.1: Overly Permissive CORS Subdomain Regex on `*.vercel.app`
- **Location:** [server/server.js](file:///e:/DEVELOPMENT/projects/lms/server/server.js#L68-L77)
- **Severity:** Medium
- **Mechanics:**  
  Line 71 evaluates:  
  `const isVercel = /^https:\/\/lms-cloud-sai(-[a-z0-9-]+)?\.vercel\.app$/i.test(cleanOrigin);`  
  Because Vercel allows anyone to register subdomains freely, an external attacker can create a project named `lms-cloud-sai-phish.vercel.app`. The server would accept cross-origin requests from this attacker domain with `credentials: true`.
- **Recommended Defensive Remediation:**  
  Remove the loose prefix regex. Restrict CORS origins strictly to exact production URLs and team-scoped Vercel preview domains (`*-sairitik008s-projects.vercel.app`).

#### Issue SEC-4.2: Infrastructure Uptime & Latency Disclosure on Health Check
- **Location:** [server/server.js](file:///e:/DEVELOPMENT/projects/lms/server/server.js#L114-L125)
- **Severity:** Low
- **Mechanics:**  
  `GET /api/health` returns `{ uptime: process.uptime(), dbLatency, database }` to unauthenticated callers. This allows external actors to track server crash/restart frequencies, monitor container spin-downs, and detect infrastructure latency spikes.
- **Recommended Defensive Remediation:**  
  Return a minimal unauthenticated response `{ status: 'ok' }` and gate granular system metrics behind administrator authentication or a shared monitoring token.

#### Issue SEC-4.3: In-Memory Rate Limiting & Backoff State
- **Location:** [server/middleware/rateLimitMiddleware.js](file:///e:/DEVELOPMENT/projects/lms/server/middleware/rateLimitMiddleware.js#L40-L48)
- **Severity:** Low
- **Mechanics:**  
  The `ExponentialBackoffTracker` uses an in-memory `new Map()` instance. If the backend is deployed across multiple container replicas or processes (e.g. cluster mode), an attacker can distribute brute-force attempts across instances without accumulating backoff penalties.
- **Recommended Defensive Remediation:**  
  For production horizontal scaling, integrate a Redis or Valkey store adapter (`rate-limit-redis`).

---

### Chunk 5: File Storage, Uploads & Static Asset Handling (Verified Clean)

- **Deep File Signature / Magic-Byte Verification:** Verified in `uploadMiddleware.js`. Validates byte headers (`0xFF 0xD8 0xFF` for JPEG, `0x89 0x50 0x4E 0x47` for PNG, `RIFF...WEBP` for WebP, `ftypmp42` for MP4). Windows PE (`MZ`) and Linux ELF binaries are rejected immediately.
- **Path Traversal & Null Byte Prevention:** Sanitizes `originalname` against `..`, `/`, `\`, and `\0`.
- **Execution Prevention:** No files are stored on or served from the local disk; all assets stream directly to Cloudinary.
- **Signed Cloudinary Uploads:** `POST /api/cloudinary/signature` is strictly restricted to authenticated administrators (`protect, admin`) and enforces an explicit folder whitelist (`lms/tutorials`, `lms/images`, `lms/materials`).

---

### Chunk 6: Role-Based Access Control (RBAC) & IDOR Protection (Verified Clean)

- **IDOR on Assessment Results:** Explicitly guarded in `server/controllers/resultController.js` lines 164-169. Non-admin users attempting to inspect another student's test result are rejected with HTTP 403 Forbidden.
- **IDOR on User Deletion:** Explicitly guarded in `server/controllers/authController.js` lines 212-215. Attempting to delete an admin account yields HTTP 400.
- **Admin Endpoints:** All administrative routes (`/api/admin/stats`, `/api/materials` [POST/PUT/DELETE], `/api/courses` [POST/PUT/DELETE], `/api/tests` [POST/PUT/DELETE]) strictly enforce `protect, admin` middleware chaining.
