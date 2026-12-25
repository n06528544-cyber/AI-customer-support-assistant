import type { Metadata } from "next";
import Link from "next/link";
import "./globals.css";

export const metadata: Metadata = {
  title: "AI Customer Support Assistant",
  description:
    "Answer customer questions from your own documents with cited sources, and hand off to a human when it matters.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="site-header">
          <div className="container">
            <Link href="/" className="brand">
              Support<span>AI</span>
            </Link>
            <nav className="nav">
              <Link href="/#features">Features</Link>
              <Link href="/#how">How it works</Link>
              <Link href="/sign-in">Sign in</Link>
              <Link href="/sign-up" className="btn btn-primary btn-sm">
                Get started
              </Link>
            </nav>
          </div>
        </header>
        {children}
        <footer>
          <div className="container">
            AI Customer Support Assistant — RAG answers with sources, human
            handoff, and per-business data isolation.
          </div>
        </footer>
      </body>
    </html>
  );
}
