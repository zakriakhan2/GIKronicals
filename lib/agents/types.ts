export type AgentSource = { type: "event" | "society"; id: string; title: string };

export type LoggedExpense = { id: string; amount: number; category: string; note: string; placeName: string | null };

/** One recorded agent-to-agent call, shown in the UI so the collaboration is visible. */
export type Handoff = { from: "trip-dine"; to: "expense-tracking"; request: string; response: string };

export type Feasibility = {
  verdict: "comfortable" | "tight" | "over_budget" | "no_budget";
  message: string;
  remainingBefore: number | null;
  remainingAfter: number | null;
  shortfall: number | null;
};

export type Recommendation = {
  placeId: string;
  name: string;
  kind: string;
  category: string;
  location: string;
  description: string;
  distanceKm: number;
  durationMinutes: number | null;
  expenseCategory: string;
  cost: { perPersonAvg: number; perPersonMin: number; perPersonMax: number; people: number; totalAvg: number; personalAverage: number | null };
  feasibility: Feasibility;
};

/** One call made to an MCP server (shown in the chat trace and on the MCP page). */
export type McpCall = { server: string; tool: string; ms: number; ok: boolean };

/** A knowledge-base passage the Campus Knowledge agent used, numbered as [n] in its answer. */
export type Citation = {
  n: number; docId: string; title: string; source: "society" | "event" | "place" | "guide" | "upload";
  heading: string; url?: string; snippet: string; score: number | null; keyword: number;
};

export type AgentResult = {
  reply: string;
  /** "ai" when a language model (Gemini or Claude) answered, "local" for the built-in fallback. */
  mode: "ai" | "local";
  toolsUsed: string[];
  sources: AgentSource[];
  notice?: string;
  /** Expenses the Expense agent recorded while answering. */
  logged?: LoggedExpense[];
  /** Trip & Dine agent: places it recommends, each with cost and budget fit from the Expense agent. */
  recommendations?: Recommendation[];
  /** Trip & Dine agent: calls it made to the Expense agent while answering. */
  handoffs?: Handoff[];
  /** Skills the agent loaded while answering (Agent Skills: see skills/ and lib/skills). */
  skillsUsed?: string[];
  /** Calls the agent made to MCP servers (see lib/mcp). */
  mcpCalls?: McpCall[];
  /** Campus Knowledge agent: passages retrieved by the RAG pipeline and cited in the reply. */
  citations?: Citation[];
};

export type ChatTurn = { role: "user" | "assistant"; content: string };

export type AgentId = "societies-events" | "expense-tracking" | "trip-dine" | "campus-knowledge";

/** One request the main agent handed to a sub-agent, with live status for the UI badges. */
export type Delegation = { id: string; agent: AgentId; request: string; status: "running" | "done" | "error"; summary?: string };

export type OrchestratorResult = AgentResult & { delegations: Delegation[]; routing: AgentId[] };

/** Newline-delimited JSON events streamed from /api/agents/orchestrator. */
export type StreamEvent =
  | { type: "route"; agents: AgentId[] }
  | { type: "delegation"; delegation: Delegation }
  | { type: "final"; result: OrchestratorResult }
  | { type: "error"; message: string };
