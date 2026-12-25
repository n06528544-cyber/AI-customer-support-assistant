"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

export default function SignUpPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const supabase = createSupabaseBrowserClient();

    const { data, error: signErr } = await supabase.auth.signUp({
      email,
      password,
      options: { data: { business_name: businessName } },
    });
    if (signErr) {
      setError(signErr.message);
      setBusy(false);
      return;
    }

    // Create the business + admin membership for the new user.
    const userId = data.user?.id;
    if (userId) {
      const { data: biz, error: bizErr } = await supabase
        .from("businesses")
        .insert({ name: businessName })
        .select("id")
        .single();
      if (bizErr) {
        setError(bizErr.message);
        setBusy(false);
        return;
      }
      const { error: memErr } = await supabase
        .from("members")
        .insert({ user_id: userId, business_id: biz.id, role: "admin" });
      if (memErr) {
        setError(memErr.message);
        setBusy(false);
        return;
      }
    }

    setBusy(false);
    router.push("/dashboard");
    router.refresh();
  }

  return (
    <main className="container">
      <div className="auth-wrap">
        <div className="card">
          <h1 style={{ marginTop: 0 }}>Create your workspace</h1>
          <p style={{ color: "var(--muted)", marginTop: 0 }}>
            Sign up and create your business in one step.
          </p>
          <form onSubmit={onSubmit}>
            <div className="field">
              <label htmlFor="business">Business name</label>
              <input
                id="business"
                className="input"
                required
                value={businessName}
                onChange={(e) => setBusinessName(e.target.value)}
                autoComplete="organization"
              />
            </div>
            <div className="field">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                className="input"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            </div>
            <div className="field">
              <label htmlFor="password">Password</label>
              <input
                id="password"
                className="input"
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            {error && <p className="error">{error}</p>}
            <button className="btn btn-primary" style={{ width: "100%" }} disabled={busy}>
              {busy ? "Creating…" : "Create account"}
            </button>
          </form>
          <p style={{ color: "var(--muted)", fontSize: "0.9rem" }}>
            Already have an account? <Link href="/sign-in">Sign in</Link>
          </p>
        </div>
      </div>
    </main>
  );
}
