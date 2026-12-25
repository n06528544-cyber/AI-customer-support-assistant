"use client";

import { useEffect, useState } from "react";

interface Conversation {
  id: string;
  status: string;
  visitor_id: string | null;
  visitor_email: string | null;
  created_at: string;
  updated_at: string;
}

interface Message {
  id: string;
  sender: string;
  content: string;
  created_at: string;
}

export default function InboxPage() {
  const [convs, setConvs] = useState<Conversation[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [messages, setMessages] = useState<Message[]>([]);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadConvs() {
    const res = await fetch("/api/conversations");
    if (!res.ok) return;
    const data = await res.json();
    setConvs(data.conversations ?? []);
    if (!activeId && data.conversations?.length) setActiveId(data.conversations[0].id);
  }

  async function loadMessages(id: string) {
    const res = await fetch(`/api/conversations/${id}`);
    if (!res.ok) return;
    const data = await res.json();
    setMessages(data.messages ?? []);
  }

  useEffect(() => {
    loadConvs();
    const t = setInterval(loadConvs, 8000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (activeId) loadMessages(activeId);
  }, [activeId]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!activeId || !reply.trim()) return;
    setBusy(true);
    setError(null);
    const res = await fetch(`/api/conversations/${activeId}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ content: reply }),
    });
    setBusy(false);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? "Send failed");
      return;
    }
    setReply("");
    await loadMessages(activeId);
    await loadConvs();
  }

  return (
    <div>
      <h1>Inbox</h1>
      <p className="sub">Conversations handed off from the assistant.</p>
      {error && <p className="error">{error}</p>}

      <div className="inbox">
        <div className="inbox-list">
          {convs.map((c) => (
            <div
              key={c.id}
              className={`inbox-item ${c.id === activeId ? "active" : ""}`}
              onClick={() => setActiveId(c.id)}
            >
              <div>
                <span className={`pill pill-${c.status}`}>{c.status}</span>{" "}
                <span style={{ fontSize: "0.8rem", color: "var(--muted)" }}>
                  {c.visitor_email ?? c.visitor_id ?? "visitor"}
                </span>
              </div>
              <div className="meta">{new Date(c.updated_at).toLocaleString()}</div>
            </div>
          ))}
          {convs.length === 0 && (
            <p style={{ color: "var(--muted)" }}>No conversations yet.</p>
          )}
        </div>

        <div className="chat-window">
          <div className="chat-log">
            {messages.map((m) => (
              <div key={m.id} className={`msg ${m.sender}`}>
                <div className="who">{m.sender}</div>
                {m.content}
              </div>
            ))}
            {messages.length === 0 && (
              <p style={{ color: "var(--muted)" }}>Select a conversation.</p>
            )}
          </div>
          <form className="chat-form" onSubmit={send}>
            <input
              className="input"
              placeholder="Reply as an agent…"
              value={reply}
              onChange={(e) => setReply(e.target.value)}
            />
            <button className="btn btn-primary" disabled={busy || !activeId}>
              Send
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
