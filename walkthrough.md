# ClientMind AI — Security & Architecture Walkthrough

# Security Summary

ClientMind AI enforces strict multi-tenant workspace isolation, server-only credential custody, fail-closed Hindsight memory scoping, and defensive prompt/input boundaries across every API route and storage table.

1. **Workspace & Tenant Isolation (`org_id`, `owner_user_id`, `client_id`)**
   - Every newly registered workspace receives a collision-resistant unique `orgId` even when two workspaces share the same organization display name.
   - All SQLite queries on clients, interactions, proposals, outcomes, follow-ups, briefs, assistant messages, evaluation runs, and Hindsight operation logs filter explicitly by `org_id` and `owner_user_id`/`user_id`.
   - Hindsight memory writes attach `org:<orgId>`, `user:<userId>`, and `client:<clientId>` tags, and reads execute with `tagsMatch: 'all_strict'` followed by `verifyScopedMemories()`, which fails closed if any returned item lacks matching scope tags or contains conflicting client/org tags.

2. **Credential & Session Security**
   - Passwords are salted per user with 16-byte random salts and `crypto.scryptSync`, verified using `crypto.timingSafeEqual`.
   - Session tokens are HMAC-SHA256 signed with timing-safe signature verification (`SESSION_SECRET` or server-side ephemeral CSPRNG fallback) and stored solely in browser memory (`localStorage` is reserved strictly for non-sensitive UI preferences such as `dark`/`light`/`system` theme mode).
   - Third-party secrets (`HINDSIGHT_API_KEY`, `GROQ_API_KEY`, `GEMINI_API_KEY`) never leave the Express backend; `GET /api/settings` exposes only sanitized connection diagnostics and key-presence booleans.

3. **Prompt Injection, Input Validation & HTTP Hardening**
   - All mutable endpoints validate payloads via strict `zod` schemas and parameterized `node:sqlite` prepared statements.
   - Client profiles, recalled memory snippets, and untrusted user transcripts are encapsulated in explicit XML data tags (`<client_profile_data>`, `<hindsight_recalled_memories>`, `<untrusted_client_transcript>`) with instructions treating enclosed text as untrusted data.
   - Express sets `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy: camera=(), microphone=(), geolocation=()`, `Cross-Origin-Resource-Policy: same-origin`, disables `X-Powered-By`, restricts CORS to known/configured origins, and applies per-IP sliding-window rate limiters to auth and AI routes.

4. **Data Quality, Provenance, Contradictions & Retention**
   - Trivial greetings/noise (`"ok"`, `"thanks"`, `<12` alphanumeric chars) are blocked before hitting external memory storage, and identical interactions within the client window are deduplicated via deterministic SHA-256 `content_hash`.
   - `memory_records` and `memory_conflicts` enforce provenance (`conversation`, `meeting`, `proposal`, `user_note`, `imported_document`, `outcome`, `profile`), TTL expiry without silent history loss, automatic contradiction detection (never overwriting an earlier value like `₹50,000` with `₹75,000` without human review), and human edits/resolutions/deletions synced with Hindsight.
   - `DELETE /api/clients/:id` and `DELETE /api/auth/account` cascade relational records cleanly and invoke `deleteClientDocumentsFromHindsight()` so workspace data and memory vectors can be purged on demand.

## PoC Verification

- **Automated Unit & Isolation Suite (`node --test tests/isolation_and_api.test.ts`)**:
  - Cross-org, cross-user, untagged, and conflicting-tag memory items are blocked fail-closed by `verifyScopedMemories()`.
  - `retainClientMemory()` refuses to fabricate retention when `HINDSIGHT_API_KEY` is empty.
  - `isTrivialNoiseContent()` filters low-signal acknowledgements while preserving substantive client constraints (`Acme Digital` React/₹50,000/avoid WordPress).
  - `createUserAccount()` assigns distinct `orgId` values for identical org names, seeds sample accounts (`Aarav Retail`, `Acme Digital`, `Kaveri Organics`), and `deleteUserAccountRecords()` removes all workspace records cleanly.
  - `memoryLifecycleService` verifies provenance tracking, automatic contradiction detection (`₹50,000` vs `₹75,000` preserved without overwrite), TTL expiry (`expired` evaluation), human conflict resolution/correction/deletion, and strict cross-client isolation.
  - `hashPassword`/`verifyPassword` and `signToken`/`verifyToken` reject invalid passwords and tampered Bearer tokens.
- **Live HTTP & Cross-Restart Verification**:
  - Express server runs on port 3000 with hardened HTTP headers, strict origin CORS rejection (`403`), un-truncated `/api/dashboard` metrics, memory lifecycle & conflict resolution endpoints, validated interaction noise/dedupe handling, global search (`GET /api/search`), notifications (`GET /api/notifications`), paginated memory audit (`GET /api/memory/explorer`), assistant client-disambiguation (`clarificationNeeded`), and SQLite persistence verified across server restarts.
