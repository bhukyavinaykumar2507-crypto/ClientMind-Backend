# ClientMind AI

**Every conversation remembered. Every client understood. Every decision smarter.**

ClientMind AI is a persistent-memory business intelligence agent powered by **Hindsight Cloud** (`@vectorize-io/hindsight-client`), **Groq** (`openai/gpt-oss-120b`) with Gemini fallback, **React 19**, **TypeScript**, and **Express + SQLite (`node:sqlite`)**.

> *Most CRMs store what happened. ClientMind AI remembers why it happened and uses that experience to improve what happens next.*

---

## Architecture Overview

```
+------------------------------------------------------------------------+
|                             React + Vite UI                            |
| Dashboard · Clients & Relationship Intel · AI Assistant (Before/After) |
| Memory Intelligence Center · AI Meeting Copilot · Proposal Intel       |
| Outcome Learning Loop · Follow-ups · Evaluation Lab · Judging Mode     |
+------------------------------------+-----------------------------------+
                                     | Authorization: Bearer <token>
                                     v
+------------------------------------------------------------------------+
|                      Express API Server (server.ts)                    |
|  - scrypt Auth & Org/User/Client Ownership Enforcement                 |
|  - Prompt Injection Boundaries (<recalled_memory_evidence>)            |
|  - Fail-Closed Cross-Client Memory Scope Guard                         |
|  - Memory Evidence Attribution (Client, Source, Op Status, Influence)  |
+------------------+----------------------------------+------------------+
                   |                                  |
                   v                                  v
+----------------------------------+   +---------------------------------+
|      SQLite (node:sqlite)        |   |   Hindsight Cloud SDK (v1.3)    |
|  - Users, Clients, Proposals     |   |  - retain() w/ strict tags      |
|  - Interactions, Outcomes        |   |  - recall(tagsMatch:            |
|  - Follow-ups, Evaluation Runs   |   |      "all_strict")              |
|  - Operation Audit Ledger        |   |  - reflect(includeFacts)        |
+----------------------------------+   +----------------+----------------+
                                                        |
                                                        v
                                       +---------------------------------+
                                       |  Groq LLM (openai/gpt-oss-120b) |
                                       |  + Gemini fallback (Zod JSON)   |
                                       +---------------------------------+
```

---

## Hindsight Memory Lifecycle, Provenance & Isolation

1. **Retain**: Every captured interaction, quick-intake note, client profile baseline, assistant insight, and recorded business outcome is retained into the configured Hindsight bank (`HINDSIGHT_BANK_ID`, default `clientmind-dev`) with deterministic `documentId` and mandatory scope tags:
   - `org:<orgId>`
   - `user:<userId>`
   - `client:<clientId>`
   - `category:<category>`
2. **Recall**: Before answering questions, generating meeting briefs, running Before/After comparisons, or crafting proposals, the backend calls `client.recall(bankId, query, { tags: [...], tagsMatch: 'all_strict', includeEntities: true })`.
3. **Fail-Closed Verification**: `verifyScopedMemories()` inspects every returned memory item's tags and metadata on the server and drops any unit that does not explicitly match the authenticated user's `orgId`, `userId`, and selected `clientId`.
4. **Provenance, Freshness/Expiry & Contradiction Detection**:
   - Extracted client facts store provenance (`conversation`, `meeting`, `proposal`, `user_note`, `imported_document`, `outcome`, `profile`), timestamps, and freshness state (`current`, `temporary` with `expiresAt` TTL, `historical`, `expired`, `outdated`, `unverified`).
   - Conflicting values (such as a newer budget `₹75,000` vs earlier `₹50,000`) never silently overwrite historical context: the newer fact is flagged `unverified` and an `unresolved` record is created in `memory_conflicts` for human review (`Confirm Newer`, `Keep Earlier`, `Correct / Merge`, or `Dismiss`), syncing edits/deletes with Hindsight.
5. **Explainable Evidence Attribution**: Every memory-powered response and proposal enriches retrieved evidence with retrieved memory content, associated client, source interaction/context, live Hindsight operation status, and influence explanation.
6. **Reflect & Delete**: `reflect()` synthesizes longitudinal observations (`includeFacts: true`), and deleting a memory or client calls `deleteDocument()` for scoped Hindsight cleanup.

---

## Setup Instructions

### 1. Install Dependencies
```bash
npm install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` (or configure secrets in your hosting platform):
```bash
cp .env.example .env
```
Environment variables (server-side only — never expose keys in browser code):
- `HINDSIGHT_API_KEY`: Your Hindsight Cloud API key
- `HINDSIGHT_API_URL`: Hindsight endpoint (default `https://api.hindsight.vectorize.io`)
- `HINDSIGHT_BANK_ID`: Memory bank ID (default `clientmind-dev`)
- `HINDSIGHT_ORG`: Organisation name (`ClientMind AI`)
- `GROQ_API_KEY`: GroqCloud API key (`openai/gpt-oss-120b`)
- `GEMINI_API_KEY`: Optional server-side fallback key when `GROQ_API_KEY` is unset
- `SESSION_SECRET`: HMAC signing key for session tokens (strongly recommended in production)
- `DEMO_ACCESS_PASSCODE`: Optional single-passcode workspace access override

### 3. Run Locally
```bash
npm run dev
```
Open `http://localhost:3000`. Sign in or create a new workspace account (sample demo clients — **Aarav Retail**, **Acme Digital**, and **Kaveri Organics** — are seeded with `Demo Sample` labels).

### 4. Production Build & Tests
```bash
npm test
npm run build
NODE_ENV=production npm start
```

---

## API Reference

| Method | Endpoint | Purpose |
| --- | --- | --- |
| `GET` | `/api/health` | Server, SQLite, Hindsight `getVersion()`, and LLM status |
| `GET` | `/api/auth/status` | Workspace bootstrap & session check |
| `POST` | `/api/auth/register` / `/api/auth/login` | Account registration, login, and Bearer token issuance |
| `GET` | `/api/dashboard` | Un-truncated real metrics, status summary, insights, and risks |
| `GET/POST` | `/api/clients` | List/search/filter clients or create (+ profile retain) |
| `GET/PATCH/DELETE` | `/api/clients/:id` | Manage client and purge scoped Hindsight documents |
| `POST` | `/api/quick-memory` | Natural-language client intake -> extract + retain |
| `GET/POST` | `/api/clients/:id/relationship-intelligence` | Client preference evolution, objections, risks & 7-stage loop |
| `GET/POST` | `/api/clients/:id/interactions` | Capture interactions, detect contradictions, retain to Hindsight |
| `GET/POST/PATCH/DELETE` | `/api/clients/:id/memory-lifecycle` | Provenance, freshness/TTL rules, and human memory corrections |
| `POST` | `/api/clients/:id/memory-conflicts/:conflictId/resolve` | Side-by-side human contradiction resolution (`kept_newer`, `kept_older`, `merged_custom`, `dismissed`) |
| `GET/POST` | `/api/clients/:id/assistant` | Recall + Reflect grounded Q&A with evidence attribution & disambiguation |
| `POST` | `/api/clients/:id/compare-memory` | Live Mode A (no memory) vs Mode B (Hindsight memory) test |
| `GET` | `/api/memory/explorer` | Live Hindsight `listMemories()` (paginated) and operations audit log |
| `POST` | `/api/memory/recall-test` / `reflect-test` | Direct scoped Hindsight recall and reflect inspectors |
| `POST` | `/api/clients/:id/briefs` | AI Meeting Copilot evidence-backed pre-meeting brief |
| `GET/POST/PATCH` | `/api/clients/:id/proposals` | Generate outcome-informed proposals with version comparison |
| `GET/POST` | `/api/clients/:id/outcomes` | Record win/loss/rejection reasons and retain in Hindsight |
| `GET/POST/PATCH/DELETE` | `/api/followups` | Confirmed commitment & follow-up tracker |
| `POST` | `/api/evaluation/run` | Execute 10-case Evaluation Laboratory verification suite |
| `GET` | `/api/evaluation/scorecard` | Live Memory Intelligence Scorecard metrics |
| `POST` | `/api/verification/e2e` | Run 5-stage live End-to-End Hindsight memory proof |
| `GET` | `/api/judging/overview` | Live health, scorecard, and loop telemetry for Judging Mode |

---

## Live Demonstration Flow (Acme Digital & Aarav Retail)

1. Open **Live Memory** -> click **Run Acme Digital 10-Step E2E** to execute live interaction capture, trivial-noise blocking, semantic recall, persistence check, reflect synthesis, Proposal v1 -> rejection outcome -> Proposal v2 adaptation, and Aarav Retail cross-client isolation in sequence.
2. Open **Memory Explorer** -> inspect **Contradictions & Human Review** and **Stored Facts Provenance & Freshness Ledger**; add facts with optional TTL expiry, log conflicting budget notes (`₹50,000` vs `₹75,000`) to inspect side-by-side resolution, or edit/confirm/outdate/delete records synced with Hindsight.
3. Open **AI Assistant** -> ask `"What website design should we recommend for Aarav Retail?"` or switch to **Before vs After Memory** to compare generic vs Hindsight-grounded answers with evidence attribution.
4. Open **Dashboard** -> verify live metric refresh (`Retain`, `Recall`, `Reflect`, `Retained Memories`), `Demo Sample` labels, operation status counts (`Succeeded`, `Failed`, `Pending`, `Guarded / Skipped`), and `Client Intelligence Insights`.
