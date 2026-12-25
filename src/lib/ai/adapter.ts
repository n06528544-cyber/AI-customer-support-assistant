import { config } from "@/lib/config";

export type ChatRole = "system" | "user" | "assistant";
export interface ChatMessage {
  role: ChatRole;
  content: string;
}

export interface ChatOptions {
  system?: string;
  mockContext?: string; // used only by the mock provider to ground its demo answer
  maxTokens?: number;
  temperature?: number;
}

export interface Adapter {
  chat(messages: ChatMessage[], opts?: ChatOptions): Promise<string>;
  embed(texts: string[]): Promise<number[][]>;
}

/** Deterministic, dependency-free pseudo-embedding so the app works with no AI key. */
function hashEmbedding(text: string, dims: number): number[] {
  const vec = new Array<number>(dims).fill(0);
  const tokens = text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(Boolean);
  for (const tok of tokens) {
    let h = 2166136261;
    for (let i = 0; i < tok.length; i++) {
      h ^= tok.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    vec[Math.abs(h) % dims] += 1;
  }
  const norm = Math.sqrt(vec.reduce((s, v) => s + v * v, 0)) || 1;
  return vec.map((v) => v / norm);
}

class MockAdapter implements Adapter {
  async chat(_messages: ChatMessage[], opts?: ChatOptions): Promise<string> {
    const ctx = (opts?.mockContext ?? "").trim();
    const intro =
      "_(Demo mode — the `mock` AI provider is active. Set `AI_PROVIDER=openai` " +
      "with `OPENAI_API_KEY` to get real, grounded LLM answers.)_\n\n";
    if (!ctx) {
      return (
        intro +
        "I couldn't find anything about that in the uploaded documents. " +
        "A human agent can help — would you like me to connect you?"
      );
    }
    return (
      intro +
      "Here is what your knowledge base says about that:\n\n" +
      ctx
        .split("\n")
        .filter(Boolean)
        .map((c) => `- ${c}`)
        .join("\n")
    );
  }
  async embed(texts: string[]): Promise<number[][]> {
    return texts.map((t) => hashEmbedding(t, config.embeddingDimensions));
  }
}

class OpenAIAdapter implements Adapter {
  async chat(messages: ChatMessage[], opts?: ChatOptions): Promise<string> {
    const sys: ChatMessage[] = opts?.system
      ? [{ role: "system", content: opts.system }]
      : [];
    const res = await fetch(`${config.openai.baseUrl}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.openai.apiKey}`,
      },
      body: JSON.stringify({
        model: config.openai.chatModel,
        messages: [...sys, ...messages],
        max_tokens: opts?.maxTokens ?? 600,
        temperature: opts?.temperature ?? 0.2,
        stream: false,
      }),
    });
    if (!res.ok) {
      throw new Error(`OpenAI chat error ${res.status}: ${await res.text()}`);
    }
    const data = await res.json();
    return data.choices?.[0]?.message?.content?.trim() ?? "";
  }
  async embed(texts: string[]): Promise<number[][]> {
    const res = await fetch(`${config.openai.baseUrl}/embeddings`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.openai.apiKey}`,
      },
      body: JSON.stringify({ model: config.openai.embedModel, input: texts }),
    });
    if (!res.ok) {
      throw new Error(`OpenAI embed error ${res.status}: ${await res.text()}`);
    }
    const data = await res.json();
    return data.data.map((d: { embedding: number[] }) => d.embedding);
  }
}

class AnthropicAdapter implements Adapter {
  async chat(messages: ChatMessage[], opts?: ChatOptions): Promise<string> {
    const sys = opts?.system ?? "You are a helpful support assistant.";
    const res = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-api-key": config.anthropic.apiKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: config.anthropic.model,
        system: sys,
        max_tokens: opts?.maxTokens ?? 600,
        temperature: opts?.temperature ?? 0.2,
        messages: messages.filter((m) => m.role !== "system"),
      }),
    });
    if (!res.ok) {
      throw new Error(`Anthropic error ${res.status}: ${await res.text()}`);
    }
    const data = await res.json();
    return (data.content?.[0]?.text ?? "").trim();
  }
  async embed(texts: string[]): Promise<number[][]> {
    // Anthropic has no embeddings API — fall back to OpenAI if configured.
    if (config.openai.apiKey) return new OpenAIAdapter().embed(texts);
    return texts.map((t) => hashEmbedding(t, config.embeddingDimensions));
  }
}

let cached: Adapter | null = null;

export function getAdapter(): Adapter {
  if (cached) return cached;
  switch (config.aiProvider) {
    case "openai":
      if (!config.openai.apiKey)
        throw new Error("AI_PROVIDER=openai but OPENAI_API_KEY is not set.");
      cached = new OpenAIAdapter();
      break;
    case "anthropic":
      if (!config.anthropic.apiKey)
        throw new Error("AI_PROVIDER=anthropic but ANTHROPIC_API_KEY is not set.");
      cached = new AnthropicAdapter();
      break;
    default:
      cached = new MockAdapter();
  }
  return cached;
}
