"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface Stats {
  conversations: number;
  messages: number;
  escalations: number;
  tokens: number;
  cost: number;
}

export default function OverviewPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const supabase = createSupabaseBrowserClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const { data: member } = await supabase
        .from("members")
        .select("business_id")
        .eq("user_id", user.id)
        .limit(1)
        .maybeSingle();
      if (!member) {
        setError("No business found for this account.");
        return;
      }
      const bid = member.business_id;

      const [conv, msgs, esc, usage] = await Promise.all([
        supabase.from("conversations").select("id", { count: "exact", head: true }).eq("business_id", bid),
        supabase.from("messages").select("id", { count: "exact", head: true }).eq("business_id", bid),
        supabase.from("escalations").select("id", { count: "exact", head: true }).eq("business_id", bid).eq("resolved", false),
        supabase.from("usage_daily").select("tokens,cost").eq("business_id", bid),
      ]);

      const tokens = (usage.data ?? []).reduce((s, r) => s + (r.tokens ?? 0), 0);
      const cost = (usage.data ?? []).reduce((s, r) => s + Number(r.cost ?? 0), 0);
      setStats({
        conversations: conv.count ?? 0,
        messages: msgs.count ?? 0,
        escalations: esc.count ?? 0,
        tokens,
        cost,
      });
    })();
  }, []);

  return (
    <div>
      <h1>Overview</h1>
      <p className="sub">Your assistant at a glance.</p>
      {error && <p className="error">{error}</p>}
      {stats ? (
        <div className="stat-grid">
          <div className="stat"><div className="num">{stats.conversations}</div><div className="label">Conversations</div></div>
          <div className="stat"><div className="num">{stats.messages}</div><div className="label">Messages</div></div>
          <div className="stat"><div className="num">{stats.escalations}</div><div className="label">Open escalations</div></div>
          <div className="stat"><div className="num">{stats.tokens.toLocaleString()}</div><div className="label">Tokens used</div></div>
          <div className="stat"><div className="num">${stats.cost.toFixed(4)}</div><div className="label">Estimated cost</div></div>
        </div>
      ) : (
        !error && <p style={{ color: "var(--muted)" }}>Loading…</p>
      )}

      <div className="card">
        <h3>Next steps</h3>
        <p>
          1. Upload documents in the{" "}
          <Link href="/dashboard/knowledge">knowledge base</Link>.{" "}
          2. Copy the embed snippet from{" "}
          <Link href="/dashboard/settings">settings</Link>.{" "}
          3. Watch escalations arrive in the{" "}
          <Link href="/dashboard/inbox">inbox</Link>.
        </p>
      </div>
    </div>
  );
}
