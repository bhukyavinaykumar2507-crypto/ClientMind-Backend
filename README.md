# ClientMind AI

**Every conversation remembered. Every client understood. Every decision smarter.**

ClientMind AI is a persistent-memory business intelligence agent powered by **Hindsight Cloud** (`@vectorize-io/hindsight-client`), **Groq** (`openai/gpt-oss-120b`), **React**, **TypeScript**, and **Express + SQLite**.

> *Most CRMs store what happened. ClientMind AI remembers why it happened and uses that experience to improve what happens next.*

---

## Architecture Overview

```
+-------------------------------------------------------------------+
|                        React + Vite UI                            |
| Dashboard · Clients · AI Assistant · Memory Explorer · Briefs     |
| Proposals · Outcome Learning · Follow-ups · Evaluation · Settings |
+---------------------------------+---------------------------------+
                                  | Authorization: Bearer <token>
                                  v
+-------------------------------------------------------------------+
|                    Express API Server (server.ts)                 |
|  - scrypt Auth & Org/User/Client Ownership Enforcement            |
|  - Prompt Injection Boundaries (<recalled_memory_evidence>)       |
|  - Fail-Closed Cross-Client Memory Scope Guard                    |
+----------------+--------------------------------+-----------------+
                 |                                |
                 v                                v
+--------------------------------+   +------------------------------+
|     SQLite (node:sqlite)       |   |  Hindsight Cloud SDK (v1.3)  |
|  - Users, Clients, Proposals   |   |  - retain() w/ strict tags   |
|  - Interactions, Outcomes      |   |  - recall(tagsMatch:         |
|  - Follow-ups, Evaluation Runs |   |      "all_strict")           |
|  - Operation Audit Ledger      |   |  - reflect(includeFacts)     |
+--------------------------------+   +--------------+---------------+
                                                    |
                                                    v
                                     +------------------------------+
                                     |  Groq LLM (gpt-oss-120b)     |
                                     |  (w/ Zod JSON validation)    |
                                     +------------------------------+
```

---

## Hindsight Memory Lifecycle & Isolation

1. **Retain**: Every captured interaction, profile baseline, assistant insight, and recorded business outcome is retained into the configured Hindsight bank (`HINDSIGHT_BANK_ID`, default `clientmind-dev`) with deterministic `documentId` and mandatory scope tags:
   - `org:<orgId>`
   - `user:<userId>`
   - `client:<clientId>`
   - `category:<category>`
2. **Recall**: Before answering questions, generating meeting briefs, or crafting proposals, the backend calls `client.recall(bankId, query, { tags: [...], tagsMatch: 'all_strict', includeEntities: true })`.
3. **Fail-Closed Verification**: `verifyScopedMemories()` inspects every returned memory item's tags and metadata on the server and drops any unit that does not explicitly match the authenticated user's `orgId`, `userId`, and selected `clientId`.
4. **Reflect**: Synthesizes longitudinal observations (`includeFacts: true`) across interactions and outcomes.
5. **Delete**: Deleting a client calls `client.deleteDocument()` for every retained document ID associated with that client.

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
Required secrets:
- `HINDSIGHT_API_KEY`: Your Hindsight Cloud API key
- `HINDSIGHT_API_URL`: Hindsight endpoint (default `https://api.hindsight.vectorize.io`)
- `HINDSIGHT_BANK_ID`: Memory bank ID (default `clientmind-dev`)
- `HINDSIGHT_ORG`: Organisation name (`ClientMind AI`)
- `GROQ_API_KEY`: GroqCloud API key (`openai/gpt-oss-120b`)
- `GEMINI_API_KEY`: Optional server-side fallback key when `GROQ_API_KEY` is unset

### 3. Run Locally
```bash
npm run dev
```
Open `http://localhost:3000`. On first launch, claim your workspace admin account in the setup form (two sample clients — **Aarav Retail** and **Kaveri Organics** — are seeded automatically).

### 4. Production Build & Start
```bash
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
| `GET/POST` | `/api/clients/:id/interactions` | Capture interactions, extract facts, retain to Hindsight |
| `GET/POST` | `/api/clients/:id/assistant` | Recall + Reflect grounded Q&A with no-memory comparison |
| `GET` | `/api/memory/explorer` | Live Hindsight `listMemories()` and operations audit log |
| `POST` | `/api/memory/recall-test` | Direct Hindsight recall inspector with retrieval scores |
| `POST` | `/api/clients/:id/briefs` | Generate evidence-backed pre-meeting brief |
| `GET/POST` | `/api/clients/:id/proposals` | Generate outcome-informed proposals |
| `GET/POST` | `/api/clients/:id/outcomes` | Record win/loss/rejection reasons and retain in Hindsight |
| `GET/POST/PATCH/DELETE` | `/api/followups` | Confirmed commitment & follow-up tracker |
| `POST` | `/api/evaluation/run` | Execute 10-case live Hindsight & isolation verification suite |

---

## Competition Demonstration Flow (Aarav Retail)

1. Open **Clients** -> select **Aarav Retail (Sample)** -> click **Load Demo Interaction 1** -> submit **Extract Facts & Retain Memory**.
2. Open **AI Assistant** -> ask `"What website design should we recommend for Aarav Retail?"` -> inspect recalled Hindsight evidence and the No-Memory Baseline comparison.
3. Open **Outcome Learning** -> click **Load Demo Rejection (Step 3)** -> record `"The proposal was rejected because the client felt the package exceeded the available budget."` -> retain in Hindsight.
4. Open **Proposals** -> click **Load Demo Prompt 4** -> **Generate Smart Proposal** -> see how the proposal adapts within ₹40,000 and explains how the prior rejection shaped the recommendation.
5. Sign out / restart the server, sign back in, and ask the **AI Assistant** about Aarav Retail again to verify persistent cross-session recall via Hindsight.
6. Open **Evaluation** -> click **Run Evaluation Suite** to inspect genuine pass/fail/skipped diagnostics across all 10 judging criteria.
