"use client";

import { useEffect, useRef, useState } from "react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

interface Doc {
  id: string;
  name: string;
  status: string;
  error: string | null;
  pages: number | null;
  created_at: string;
}

export default function KnowledgePage() {
  const [docs, setDocs] = useState<Doc[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function load() {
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
      .from("documents")
      .select("id,name,status,error,pages,created_at")
      .eq("business_id", member.business_id)
      .order("created_at", { ascending: false });
    setDocs((data ?? []) as Doc[]);
  }

  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);

  async function onFile(file: File) {
    setError(null);
    setNotice(null);
    setBusy(true);
    try {
      const presign = await fetch("/api/upload/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: file.name, type: file.type, size: file.size }),
      });
      const p = await presign.json();
      if (!presign.ok) throw new Error(p.error ?? "Presign failed");

      const supabase = createSupabaseBrowserClient();
      const { error: upErr } = await supabase.storage
        .from("documents")
        .uploadToSignedUrl(p.path, p.token, file);
      if (upErr) throw upErr;

      setNotice(`Uploaded ${file.name} — processing started.`);
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  return (
    <div>
      <h1>Knowledge base</h1>
      <p className="sub">
        Upload PDFs, Word documents or text files. They are chunked, embedded
        and indexed in the background.
      </p>

      <div
        className="dropzone"
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          const f = e.dataTransfer.files?.[0];
          if (f) onFile(f);
        }}
      >
        {busy ? "Uploading…" : "Click or drop a file (PDF, DOCX, TXT, MD, CSV — 10 MB max)"}
        <input
          ref={inputRef}
          type="file"
          hidden
          accept=".pdf,.docx,.doc,.txt,.md,.csv"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onFile(f);
          }}
        />
      </div>
      {error && <p className="error">{error}</p>}
      {notice && <p className="success">{notice}</p>}

      <table className="tbl">
        <thead>
          <tr>
            <th>Name</th>
            <th>Status</th>
            <th>Pages</th>
            <th>Error</th>
            <th>Uploaded</th>
          </tr>
        </thead>
        <tbody>
          {docs.map((d) => (
            <tr key={d.id}>
              <td>{d.name}</td>
              <td>
                <span className={`pill pill-${d.status}`}>{d.status}</span>
              </td>
              <td>{d.pages ?? "—"}</td>
              <td style={{ color: "var(--danger)" }}>{d.error ?? ""}</td>
              <td>{new Date(d.created_at).toLocaleString()}</td>
            </tr>
          ))}
          {docs.length === 0 && (
            <tr>
              <td colSpan={5} style={{ color: "var(--muted)" }}>
                No documents yet.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
