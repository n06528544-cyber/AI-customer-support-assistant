import { NextRequest } from "next/server";
import { createSupabaseAdmin } from "@/lib/supabase/admin";
import { getBusinessByWidgetKey, domainAllowed } from "@/lib/business";
import { getAdapter, type ChatMessage } from "@/lib/ai/adapter";
import { retrieveChunks } from "@/lib/search";
import { rateLimit } from "@/lib/rate-limit";
import { captureException } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const HUMAN_RE =
  /\b(human|agent|real person|speak to|talk to|connect me|live (person|agent))\b/i;

function stream(text: string, extra: Record<string, string>) {
  const encoder = new TextEncoder();
  const stream = new ReadableStream({
    start(controller) {
      // Enqueue in slices so the widget renders progressively.
      for (let i = 0; i < text.length; i += 32) {
        controller.enqueue(encoder.encode(text.slice(i, i + 32)));
      }
      controller.close();
    },
  });
  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-store",
      ...Object.fromEntries(Object.entries(extra).map(([k, v]) => [`x-${k}`, v])),
    },
  });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const {
      widgetKey,
      domain,
      message,
      conversationId,
      visitorId,
      rating,
      messageId,
    } = body as {
      widgetKey?: string;
      domain?: string;
      message?: string;
      conversationId?: string;
      visitorId?: string;
      rating?: number;
      messageId?: string;
    };

    if (!widgetKey) return new Response("widgetKey required", { status: 400 });
    const host = domain ?? req.headers.get("origin") ?? "";

    const admin = createSupabaseAdmin();
    const business = await getBusinessByWidgetKey(admin, widgetKey);
    if (!business) return new Response("Unknown widget key", { status: 404 });
    if (!domainAllowed(business.allowed_domains, host))
      return new Response("Domain not allowed", { status: 403 });

    // Rate limit + monthly spend cap.
    const rl = await rateLimit(`chat:${business.id}:${visitorId ?? host}`, 30, 60);
    if (!rl.success) return new Response("Rate limited", { status: 429 });

    // Resolve / create conversation.
    let convId = conversationId;
    if (!convId) {
      const { data: conv, error } = await admin
        .from("conversations")
        .insert({ business_id: business.id, visitor_id: visitorId ?? null, status: "bot" })
        .select("id")
        .single();
      if (error || !conv) throw error ?? new Error("create conversation failed");
      convId = conv.id;
    }
    if (!convId) throw new Error("conversation id missing");

    // Persist the visitor message.
    const userText = (message ?? "").trim();
    if (userText) {
      await admin.from("messages").insert({
        conversation_id: convId,
        business_id: business.id,
        sender: "visitor",
        content: userText,
      });
    }

    // Record a rating on a previous bot answer and detect repeated unhelpful.
    if (typeof rating === "number" && messageId) {
      await admin.from("messages").update({ rating }).eq("id", messageId);
    }
    const { count: unhelpful } = await admin
      .from("messages")
      .select("id", { count: "exact", head: true })
      .eq("conversation_id", convId)
      .eq("sender", "bot")
      .lte("rating", 1);

    const wantsHuman = HUMAN_RE.test(userText);
    const sensitive = (business.sensitive_topics ?? []).some((t) =>
      userText.toLowerCase().includes(t.toLowerCase()),
    );

    const escalate = async (reason: string, summary: string, askEmail: boolean) => {
      await admin
        .from("escalations")
        .insert({
          conversation_id: convId,
          business_id: business!.id,
          reason,
          summary,
        });
      await admin
        .from("conversations")
        .update({ status: "waiting" })
        .eq("id", convId);
      const msg = askEmail
        ? "I'm handing this to a human agent. Please leave your email and we'll follow up shortly."
        : "I'm connecting you with a human agent now.";
      await admin.from("messages").insert({
        conversation_id: convId,
        business_id: business!.id,
        sender: "bot",
        content: msg,
      });
      await bumpUsage(admin, business!.id, 1, 0, 0);
      return stream(msg, {
        "conversation-id": convId!,
        escalated: "true",
        status: "waiting",
      });
    };

    if (wantsHuman) return escalate("visitor_request", userText, false);
    if (sensitive)
      return escalate("sensitive_topic", `Topic: ${userText.slice(0, 120)}`, false);
    if ((unhelpful ?? 0) >= 2)
      return escalate("repeated_unhelpful", "Two unhelpful ratings", true);

    if (!userText) {
      return stream("How can I help you?", {
        "conversation-id": convId,
        escalated: "false",
        status: "bot",
      });
    }

    // RAG: embed the question and retrieve this business's chunks.
    const adapter = getAdapter();
    const [embedding] = await adapter.embed([userText]);
    const chunks = await retrieveChunks(admin, business.id, embedding, userText, 5);

    if (!chunks.length) {
      return escalate("no_answer", "No relevant document found", true);
    }

    const context = chunks
      .map(
        (c, i) =>
          `[${i + 1}] (${c.document_name ?? "doc"}${c.page ? ", p." + c.page : ""})\n${c.content}`,
      )
      .join("\n\n");

    const history = await admin
      .from("messages")
      .select("sender,content")
      .eq("conversation_id", convId)
      .order("created_at", { ascending: true })
      .limit(12);
    const prior: ChatMessage[] = (history.data ?? []).map((m) => ({
      role: m.sender === "visitor" ? "user" : "assistant",
      content: m.content,
    }));

    const system =
      `You are ${business.bot_name}, a customer support assistant for ${business.name}. ` +
      `Tone: ${business.tone}. Answer ONLY using the numbered sources below. ` +
      `If the answer isn't in the sources, say you don't know and offer to connect the visitor with a human. ` +
      `Keep the reply under ${business.max_answer_tokens} tokens and cite source numbers like [1] when used.\n\n` +
      `SOURCES:\n${context}`;

    const answer = await adapter.chat(
      [...prior, { role: "user", content: userText }],
      { system, mockContext: context, maxTokens: business.max_answer_tokens },
    );

    const cited = chunks.map((c) => ({
      id: c.id,
      content: c.content,
      document_name: c.document_name,
      page: c.page,
    }));
    const tokens = Math.ceil(answer.length / 4);

    await admin.from("messages").insert({
      conversation_id: convId,
      business_id: business.id,
      sender: "bot",
      content: answer,
      cited_chunks: cited,
      tokens,
    });
    await bumpUsage(admin, business.id, 1, tokens, estimateCost(tokens));

    return stream(answer, {
      "conversation-id": convId,
      escalated: "false",
      status: "bot",
    });
  } catch (err) {
    captureException(err);
    return new Response("Internal error", { status: 500 });
  }
}

async function bumpUsage(
  admin: any,
  businessId: string,
  messages: number,
  tokens: number,
  cost: number,
) {
  const day = new Date().toISOString().slice(0, 10);
  const { data } = await admin
    .from("usage_daily")
    .select("messages,tokens,cost")
    .eq("business_id", businessId)
    .eq("day", day)
    .maybeSingle();
  if (data) {
    await admin
      .from("usage_daily")
      .update({
        messages: data.messages + messages,
        tokens: data.tokens + tokens,
        cost: Number(data.cost) + cost,
      })
      .eq("business_id", businessId)
      .eq("day", day);
  } else {
    await admin.from("usage_daily").insert({
      business_id: businessId,
      day,
      messages,
      tokens,
      cost,
    });
  }
}

function estimateCost(tokens: number): number {
  // Rough OpenAI gpt-4o-mini cost: $0.00015 / 1k input + $0.0006 / 1k output.
  return Number(((tokens / 1000) * 0.0004).toFixed(6));
}
