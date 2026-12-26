# Gikronicles

**CS325 Software Engineering**

**Team members**

- Muhammad Zakria Khan (2024493)
- Muhammad Abu Bakar (2024332)
- Muhammad Sudais (2024469)

[Watch the demo video](https://drive.google.com/drive/folders/1gnciA0KN_Q7v5OIkcuNLttoXd4H7JYMY?dmr=1&ec=wgc-drive-globalnav-goto) 

An AI multi-agent companion for students at the Ghulam Ishaq Khan Institute (GIKI), Topi. It brings three things together that students currently juggle across WhatsApp groups and notebooks: society events, meals and short trips around campus, and daily spending.

Built with Next.js (App Router, TypeScript), Tailwind CSS, Prisma and SQLite. Everything runs locally with no external database.

## What it does

| Area | Student | Society |
|------|---------|---------|
| Events calendar (agenda and month views, filters) | Browse and ask questions | Browse |
| Society portal | n/a | Post, edit and delete events; edit the society profile |
| Expense tracker (Mess, Campus Cafe, Campus Restaurants, Trips & Outings) | Quick-log, charts, budget, chat logging | n/a |
| Trip & Dine planner | Filter places, budget-checked recommendations, one-click logging | n/a |
| AI Command Hub (page and floating drawer) | Multi-agent requests | Events agent only |

Out of scope by design: online payments, food ordering or delivery, and ride or transport booking.

## Agent architecture

One **Main Coordinating Agent** delegates to four **sub-agents**:

- **Societies & Events Agent** answers questions about events, hosting societies and past editions.
- **Expense Tracking Agent** logs expenses from plain language, summarises spending, tracks the monthly budget, and exposes `estimateOutingCost()` and `getBudgetStatus()`.
- **Trip & Dine Planner Agent** finds places and asks the Expense agent for every cost estimate and budget check (an agent-to-agent handoff that is recorded and shown in the UI).
- **Campus Knowledge Agent** answers from documents with a RAG pipeline and cites its sources (see below).

The main agent classifies each request, calls agents in sequence, passes facts between them, and shows live badges for the agents involved. Example:

> *What society events are happening this week, and suggest a dinner spot under 700 PKR based on my cafe spending so far?*

This calls the Events agent, then the Expense agent (cafe spending over 30 days), then the Trip agent, which leaves cafes out if they already make up a large share of your spending and checks each pick against your budget.

**AI mode and local mode.** With a free **Gemini** key (Google AI Studio, official `@google/genai` SDK) or a paid **Claude** key, each agent uses the language model with tool calling. Without a key, or if a model call fails, each agent falls back to a built-in rule-based version that uses the same database and services, so the app always works. The free Gemini tier has rate limits, so a burst of hub questions may briefly fall back to the built-in answers.

To enable AI mode, create a key at https://aistudio.google.com/apikey, put it in `.env` as `GEMINI_API_KEY="..."` and restart. Then open http://localhost:3000/api/agents/status while signed in to check the connection.

### Tool calling

| Used by | Tools |
|---------|-------|
| Main agent | `ask_events_agent`, `ask_expense_agent`, `ask_trip_agent`, `ask_knowledge_agent` |
| Events | `search_events`, `get_event_details`, `get_society_profile` |
| Expenses | `log_expense`, `list_recent_expenses`, `get_spending_summary`, `get_budget_status` |
| Planning | `search_places`, `estimate_outing_cost`, `check_budget_fit` |

## AI models

- **Gemini:** `gemini-flash-latest`, with `gemini-2.5-flash` and `gemini-3.5-flash` as fallbacks.
- **Claude:** `claude-sonnet-5-5` by default when a Claude key is used.
- **Embeddings:** `gemini-embedding-001`, with `text-embedding-004` as a fallback.

## RAG pipeline, MCP, Skills

These three features sit on top of the agents. The chat shows what happened under *How this was answered*, with citations, skill chips and MCP calls.

### RAG pipeline (Campus Knowledge agent, `/knowledge`)

```
Load -> Chunk -> Embed -> Store -> Retrieve -> Augment -> Generate (with [n] citations)
```

| Stage | Where | Notes |
|-------|-------|-------|
| Load | `lib/rag/corpus.ts` | Societies, events (with past editions) and places from the database, plus every `.md`/`.txt` in `knowledge/` and `knowledge/uploads/` |
| Chunk | `lib/rag/chunker.ts` | Heading-aware, about 110 words, with overlap; each chunk is embedded with its title and heading in front |
| Embed | `lib/rag/embeddings.ts` | **Gemini** `gemini-embedding-001` (768-d) when `GEMINI_API_KEY` is set, otherwise a **local TF-IDF** embedder with a small synonym list, so the pipeline works with no key |
| Store | `lib/rag/store.ts` | One JSON file, `.rag/index.json` (rebuilt automatically, safe to delete) |
| Retrieve | `lib/rag/retriever.ts` | Hybrid: cosine similarity + BM25 keywords, fused with reciprocal rank fusion, at most 2 chunks per document, relevance gate |
| Augment + Generate | `lib/agents/knowledge-agent.ts` | The model gets numbered passages and must cite `[n]`, or say the answer is not in the knowledge base. Without a model key it builds an extractive answer from the best sentences |

Re-indexing is incremental with Gemini (only new or changed documents are embedded) and happens automatically when the database or `knowledge/` changes. If Gemini fails (rate limit, no network) the index falls back to local embeddings and the Knowledge page says so. **To add your own data**, paste or upload a document on the Knowledge page, or drop `.md`/`.txt` files (handbook sections, hostel rules, society constitutions) into `knowledge/`.

### MCP (`/mcp`)

`lib/mcp/server.ts` is a real MCP server (official `@modelcontextprotocol/sdk`). Tools: `search_events`, `get_event_details`, `get_society_profile`, `search_places`, `search_knowledge`, and for signed-in students `get_spending_summary` and `get_budget_status`. The five skills are also published as MCP prompts.

- **Used by the app:** `lib/mcp/client.ts` is an MCP client. The Events and Knowledge agents discover their tools with `tools/list` and call them with `tools/call` (in-process, over an in-memory transport). The chat trace lists each MCP call and its latency.
- **Streamable HTTP:** `POST /api/mcp` for remote clients. Allowed with a signed-in session, or with `Authorization: Bearer <MCP_API_TOKEN>` (public tools only).
- **stdio:** `npm run mcp:server` for Claude Desktop (config shown on the MCP page), or `npm run mcp:inspect` to open the MCP Inspector.
- The MCP page lists servers, tools and prompts and lets you call any read-only tool. Extra servers can be added with `MCP_SERVERS`.

### Skills (`/skills`)

A skill is a folder `skills/<name>/SKILL.md` (front matter: `name`, `description`, `agents`, optional `roles`, `shortcut`) plus optional `references/*.md`. Progressive disclosure keeps prompts small: only name and description are always in the agent's prompt; the agent calls `load_skill` to get the full instructions and references when a request matches.

| Skill | Agent | Slash command | What it does |
|-------|-------|---------------|--------------|
| `weekly-digest` | Societies & Events | `/digest` | Day-by-day campus digest with clash warnings |
| `budget-coach` | Expense Tracking | `/coach` | Coaching from real spending, with category tips |
| `outing-planner` | Trip & Dine | `/outing` | Shortlist of 2 places with budget verdicts |
| `campus-qa` | Campus Knowledge | `/ask` | Cite-or-say-so rules for RAG answers |
| `announcement-writer` | Societies & Events | `/announce` (society accounts) | Ready-to-post event announcement |

Add a new skill by creating a folder; no code change is needed for AI mode. Rule-based fallbacks for `weekly-digest`, `budget-coach` and `announcement-writer` live in `lib/skills/local.ts`.

## Demo script (maps to the project requirements)

Open the app, sign in as the demo student, and run `npm run db:reset` first so event dates are current.

| Requirement | What to do |
|-------------|------------|
| **Chat window** | Open **AI Command Hub**. Click the multi-part example prompt and point out the agent badges lighting up on the diagram. |
| **Sub agents** | Same prompt: Events, then Expense, then Trip agent, with the Trip-to-Expense handoff shown. Mention the fourth, Campus Knowledge. |
| **Tool calling** | Open *How this was answered* under any reply: it lists each agent's tools (`search_events`, `get_budget_status`, ...). |
| **MCP** | Open **MCP tools**, select `search_places`, press *Call tool*. Then ask the chat "Which society hosts SoftCom?" and show the *MCP calls* line with latency. |
| **RAG** | Open **Knowledge**, search "where can I borrow textbooks", show the retrieved passages and scores. Add a document ("Hostel quiet hours", a few sentences), then in the chat ask about it and show the cited answer. Ask something unrelated to show it says it is not in the knowledge base. |
| **Skills** | In the chat click `/digest`, then `/coach`. Show the *Skill used* chip. Open **Skills** to show the `SKILL.md` behind it. |

For the best demo, set `GEMINI_API_KEY` so the agents use the model, the embeddings are semantic, and tool calling is model-driven. Everything also works without a key.

## Setup (Windows, macOS, Linux)

1. Install Node.js 20 or newer from https://nodejs.org (the LTS version).
2. Open a terminal in this folder, then run:

```bash
npm install
npm run setup     # creates prisma/dev.db and loads the GIKI seed data
npm run dev       # open http://localhost:3000
```

`.env` is included with safe local defaults. Before deploying anywhere, set your own `AUTH_SECRET` (for example `openssl rand -base64 32`).

## Environment variables

| Name | Purpose |
|------|---------|
| `DATABASE_URL` | SQLite file, default `file:./dev.db` |
| `AUTH_SECRET` | Signs session cookies. Required in production |
| `GEMINI_API_KEY` | Optional, free. Enables Gemini through Google AI Studio. Placeholder values are ignored |
| `GEMINI_MODEL` | Optional Gemini model override. Empty means auto-pick |
| `ANTHROPIC_API_KEY` | Optional, paid. Keys start with `sk-ant-` |
| `ANTHROPIC_MODEL` | Optional Claude model override |
| `LLM_PROVIDER` | Optional: `gemini` or `anthropic` when both keys are set |
| `GEMINI_EMBEDDING_MODEL` | Optional embedding model for RAG (default `gemini-embedding-001`) |
| `RAG_MIN_SCORE` | Optional minimum cosine similarity for a passage to count as an answer |
| `MCP_API_TOKEN` | Optional bearer token that lets an external MCP client call `/api/mcp` (public tools only) |
| `MCP_SERVERS` | Optional JSON list of extra MCP servers, e.g. `[{"name":"demo","url":"http://localhost:4000/mcp"}]` |

## Demo accounts

| Role | Email | Password |
|------|-------|----------|
| Student | student@giki.edu.pk | student123 |
| Society | acm@giki.edu.pk | society123 |

Every seeded society has an account at `<slug>@giki.edu.pk` with the password `society123`, for example `naqsh@giki.edu.pk`, `netronix@giki.edu.pk` or `science-society@giki.edu.pk`.

## Scripts

| Command | What it does |
|---------|--------------|
| `npm run dev` | Start the app in development |
| `npm run build` / `npm start` | Production build and server |
| `npm run setup` | Create the database and seed it |
| `npm run db:push` | Apply schema changes to the database |
| `npm run db:reset` | Wipe and reseed (also refreshes event dates) |
| `npm run typecheck` | TypeScript checks |
| `npm run mcp:server` | Run the MCP server over stdio |
| `npm run mcp:inspect` | Open the MCP Inspector against the stdio server |

## Project layout

```
app/
  (auth)/            login and register
  (app)/             signed-in shell: dashboard, events, portal, expenses, planner, hub
  api/agents/        events, expense, trip and orchestrator endpoints
  actions/           server actions (auth, events, expenses, planner)
components/          UI, charts, agent panels, command drawer
lib/
  agents/            orchestrator and four sub-agents, the expense link used for handoffs, shared types
  rag/               RAG pipeline: corpus, chunker, embeddings, store, retriever, pipeline
  mcp/               MCP server and client
  skills/            skill loader, slash commands, rule-based skill fallbacks
  services/          expense and trip services shared by the UI and the agents
prisma/              schema and seed script
skills/              Agent Skills (SKILL.md folders)
knowledge/           documents indexed by the RAG pipeline (uploads go in knowledge/uploads)
mcp/                 stdio entry point for the MCP server
```

## Manual test checklist

1. Sign in as the student: dashboard shows events, spending bars and the Ask Gikronicles box.
2. Events: filter by society and category, switch to Month view, open an event and ask "Which society is hosting this?".
3. Expenses: quick-log an entry, type `Log 350 PKR at Campus Cafe` in the chat, set a monthly budget.
4. Trip & Dine: set a max of 700 PKR, ask for a dinner under 500 PKR, click **Log this outing**.
5. Command Hub: send the multi-part example above and watch the agent badges update.
6. Sign in as `acm@giki.edu.pk`: post, edit and delete an event in the portal. Check it appears on the student calendar.
7. Narrow the browser to phone width: the sidebar becomes a menu and the hub opens as a full-width drawer.

## Troubleshooting

- **`EPERM` or "operation not permitted" during `npm run db:push` on Windows:** stop `npm run dev` first (Ctrl + C), then run the command again.
- **"Port 3000 is in use":** another copy is running. Close it, or run `npm run dev -- -p 3001`.
- **Dates look old:** seeded event dates are relative to the day you seeded. Run `npm run db:reset`.
- **AI answers don't appear (replies look rule-based):** open `/api/agents/status` while signed in. It reports whether the key works and what to fix. Restart `npm run dev` after editing `.env`. Free-tier rate limits (HTTP 429) clear after a minute.

## Data notes

Societies, events and past editions come from the GIKI Student Societies, Teams & Annual Events Guide. Venues, place costs and distances are approximate seed estimates you can edit in `prisma/seed.ts`.
