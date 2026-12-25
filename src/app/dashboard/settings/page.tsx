"use client";

import { useEffect, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { config } from "@/lib/config";

interface Business {
  id: string;
  name: string;
  bot_name: string;
  tone: string;
  widget_key: string;
  allowed_domains: string[] | null;
  sensitive_topics: string[] | null;
  monthly_message_limit: number;
  max_answer_tokens: number;
  plan: string;
}

export default function SettingsPage() {
  const [biz, setBiz] = useState<Business | null>(null);
  const [domains, setDomains] = useState("");
  const [topics, setTopics] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);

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
      if (!member) return;
      const { data } = await supabase
        .from("businesses")
        .select("*")
        .eq("id", member.business_id)
        .single();
      if (data) {
        setBiz(data as Business);
        setDomains((data.allowed_domains ?? []).join(", "));
        setTopics((data.sensitive_topics ?? []).join(", "));
      }
    })();
  }, []);

  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (!biz) return;
    setBusy(true);
    setError(null);
    setSaved(false);
    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase
      .from("businesses")
      .update({
        bot_name: biz.bot_name,
        tone: biz.tone,
        allowed_domains: domains.split(",").map((s) => s.trim()).filter(Boolean),
        sensitive_topics: topics.split(",").map((s) => s.trim()).filter(Boolean),
        monthly_message_limit: biz.monthly_message_limit,
        max_answer_tokens: biz.max_answer_tokens,
      })
      .eq("id", biz.id);
    setBusy(false);
    if (error) {
      setError(error.message);
      return;
    }
    setSaved(true);
  }

  if (!biz) return <p style={{ color: "var(--muted)" }}>Loading…</p>;

  const siteUrl = config.siteUrl;
  const snippet = `<script src="${siteUrl}/embed.js" data-widget-key="${biz.widget_key}" async></script>`;

  return (
    <div>
      <h1>Settings</h1>
      <p className="sub">Configure your assistant and embed the widget.</p>

      <form onSubmit={save} className="card" style={{ marginBottom: 24 }}>
        <div className="field">
          <label>Bot name</label>
          <input
            className="input"
            value={biz.bot_name}
            onChange={(e) => setBiz({ ...biz, bot_name: e.target.value })}
          />
        </div>
        <div className="field">
          <label>Tone</label>
          <input
            className="input"
            value={biz.tone}
            onChange={(e) => setBiz({ ...biz, tone: e.target.value })}
            placeholder="friendly and concise"
          />
        </div>
        <div className="field">
          <label>Allowed domains (comma separated)</label>
          <input
            className="input"
            value={domains}
            onChange={(e) => setDomains(e.target.value)}
            placeholder="example.com, shop.example.com"
          />
        </div>
        <div className="field">
          <label>Sensitive topics (comma separated — auto-escalate)</label>
          <input
            className="input"
            value={topics}
            onChange={(e) => setTopics(e.target.value)}
            placeholder="refund, legal, billing dispute"
          />
        </div>
        <div className="field">
          <label>Monthly message limit</label>
          <input
            className="input"
            type="number"
            value={biz.monthly_message_limit}
            onChange={(e) =>
              setBiz({ ...biz, monthly_message_limit: Number(e.target.value) })
            }
          />
        </div>
        <div className="field">
          <label>Max answer tokens</label>
          <input
            className="input"
            type="number"
            value={biz.max_answer_tokens}
            onChange={(e) =>
              setBiz({ ...biz, max_answer_tokens: Number(e.target.value) })
            }
          />
        </div>
        {error && <p className="error">{error}</p>}
        {saved && <p className="success">Saved.</p>}
        <button className="btn btn-primary" disabled={busy}>
          {busy ? "Saving…" : "Save settings"}
        </button>
      </form>

      <div className="card">
        <h3>Embed the widget</h3>
        <p style={{ color: "var(--muted)" }}>
          Paste this snippet into your website. Your widget key is public but
          only works on your allowed domains.
        </p>
        <pre className="code">{snippet}</pre>
        <p style={{ color: "var(--muted)", fontSize: "0.85rem" }}>
          Widget key: <code>{biz.widget_key}</code> · Plan: {biz.plan}
        </p>
      </div>
    </div>
  );
}
