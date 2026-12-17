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

## Hindsight Memory Lifecycle & Isolation

1. **Retain**: Every captured interaction, quick-intake note, client profile baseline, assistant insight, and recorded business outcome is retained into the configured Hindsight bank (`HINDSIGHT_BANK_ID`, default `clientmind-dev`) with deterministic `documentId` and mandatory scope tags:
   - `org:<orgId>`
   - `user:<userId>`
   - `client:<clientId>`
   - `category:<category>`
2. **Recall**: Before answering questions, generating meeting briefs, running Before/After comparisons, or crafting proposals, the backend calls `client.recall(bankId, query, { tags: [...], tagsMatch: 'all_strict', includeEntities: true })`.
3. **Fail-Closed Verification**: `verifyScopedMemories()` inspects every returned memory item's tags and metadata on the server and drops any unit that does not explicitly match the authenticated user's `orgId`, `userId`, and selected `clientId`.
4. **Explainable Evidence Attribution**: Every memory-powered response and proposal enriches retrieved evidence with:
   - Retrieved memory content
   - Associated client
   - Source interaction / document context
   - Live Hindsight operation status
   - Explanation of how that memory influenced the response
5. **Reflect**: Synthesizes longitudinal observations (`includeFacts: true`) across interactions and outcomes.
6. **Delete**: Deleting a client calls `client.deleteDocument()` for every retained document ID associated with that client.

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
- `DEMO_ACCESS_PASSCODE`: Optional single-passcode workspace access override

### 3. Run Locally
```bash
npm run dev
```
Open `http://localhost:3000`. On first launch, create your workspace admin account in the setup form (sample clients — **Aarav Retail** and **Kaveri Organics** — are seeded automatically).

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
| `POST` | `/api/auth/bootstrap` | One-time first-run admin setup |
| `POST` | `/api/auth/login` | Sign in and obtain in-memory Bearer token |
| `GET` | `/api/dashboard` | Real metrics, insights, risks, and operation breakdown |
| `GET/POST` | `/api/clients` | List or create clients (+ profile retain) |
| `GET/PATCH/DELETE` | `/api/clients/:id` | Manage client and delete Hindsight documents |
| `POST` | `/api/quick-memory` | Natural-language client intake -> extract + retain |
| `GET/POST` | `/api/clients/:id/relationship-intelligence` | Client preference evolution, objections, risks & 7-stage loop |
| `GET/POST` | `/api/clients/:id/interactions` | Capture interactions, extract facts, retain to Hindsight |
| `GET/POST` | `/api/clients/:id/assistant` | Recall + Reflect grounded Q&A with evidence attribution |
| `POST` | `/api/clients/:id/compare-memory` | Live Mode A (no memory) vs Mode B (Hindsight memory) test |
| `GET` | `/api/memory/explorer` | Live Hindsight `listMemories()` and operations audit log |
| `POST` | `/api/memory/recall-test` | Direct Hindsight recall inspector with retrieval scores |
| `POST` | `/api/memory/reflect-test` | Direct Hindsight reflect synthesis inspector |
| `POST` | `/api/clients/:id/briefs` | AI Meeting Copilot evidence-backed pre-meeting brief |
| `GET/POST` | `/api/clients/:id/proposals` | Generate outcome-informed proposals with evidence drawer |
| `GET/POST` | `/api/clients/:id/outcomes` | Record win/loss/rejection reasons and retain in Hindsight |
| `GET/POST/PATCH/DELETE` | `/api/followups` | Confirmed commitment & follow-up tracker |
| `POST` | `/api/evaluation/run` | Execute 10-case Evaluation Laboratory verification suite |
| `GET` | `/api/evaluation/scorecard` | Live Memory Intelligence Scorecard metrics |
| `POST` | `/api/verification/e2e` | Run 5-stage live End-to-End Hindsight memory proof |
| `GET` | `/api/judging/overview` | Live health, scorecard, and Aarav Retail loop telemetry for Judging Mode |

---

## Judge Demonstration Flow

1. Open **Judging Mode** for the structured 9-section presentation and click **Run 5-Stage E2E Proof** or **Run Live Comparison**.
2. Open **Clients** -> select **Aarav Retail (Sample)** -> use **Quick Client Memory Intake** or **Load Demo Interaction 1** -> **Extract Facts & Retain Memory** -> inspect **Relationship Intelligence**.
3. Open **AI Assistant** -> ask `"What website design should we recommend for Aarav Retail?"` or switch to **Before vs After Memory** -> inspect retrieved memory evidence (content, client, source interaction, operation status, and influence explanation).
4. Open **Outcome Learning** -> click **Load Demo Rejection (Step 3)** -> record `"The proposal was rejected because the client felt the package exceeded the available budget."` -> inspect all 7 stages of the **Outcome Learning Loop**.
5. Open **Proposals** -> click **Load Demo Prompt 4** -> **Generate Smart Proposal** -> see how v2 stays inside ₹40,000 and inspect **Inspect Memory Evidence**.
6. Open **Evaluation Lab** -> click **Run 10-Case Evaluation Suite** to audit retention, recall, cross-session persistence, isolation, missing-memory guardrails, and graceful failure handling with real execution timestamps.
