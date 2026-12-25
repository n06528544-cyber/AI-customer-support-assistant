import Link from "next/link";

export default function Home() {
  return (
    <main>
      <section className="hero container">
        <h1>
          Support answers from <span className="grad">your documents</span>,
          not guesses.
        </h1>
        <p className="lead">
          Upload your help center, PDFs and policies. The AI assistant answers
          visitor questions using only what it finds — with sources — and
          hands off to a human the moment it should.
        </p>
        <div className="hero-cta">
          <Link href="/sign-up" className="btn btn-primary">
            Start free
          </Link>
          <Link href="/sign-in" className="btn btn-ghost">
            Open dashboard
          </Link>
        </div>
        <p className="hero-note">
          Embed the widget on any site with one script tag. No code changes
          required.
        </p>
      </section>

      <section id="features" className="container section">
        <h2>Built for support teams</h2>
        <p className="sub">
          Every answer is grounded in your knowledge base and traceable back to
          the exact passage it came from.
        </p>
        <div className="grid">
          <div className="card">
            <div className="icon">📚</div>
            <h3>Document-grounded answers</h3>
            <p>
              PDF, Word and text uploads are chunked, embedded and searched
              semantically + by keyword. Answers cite their sources.
            </p>
          </div>
          <div className="card">
            <div className="icon">🤝</div>
            <h3>Smart human handoff</h3>
            <p>
              Visitors can ask for a human, sensitive topics and repeated
              unhelpful answers automatically escalate to your agent inbox.
            </p>
          </div>
          <div className="card">
            <div className="icon">🔒</div>
            <h3>Per-business isolation</h3>
            <p>
              Row-level security and a business filter on every search mean one
              business can never see another's data.
            </p>
          </div>
          <div className="card">
            <div className="icon">📊</div>
            <h3>Usage & cost tracking</h3>
            <p>
              Daily message, token and cost counters with monthly caps keep
              spend predictable.
            </p>
          </div>
        </div>
      </section>

      <section id="how" className="container section">
        <h2>How it works</h2>
        <div className="grid">
          <div className="card">
            <h3>1. Upload knowledge</h3>
            <p>
              Drop PDFs, Word docs or text files into the dashboard. They are
              processed in the background and indexed automatically.
            </p>
          </div>
          <div className="card">
            <h3>2. Embed the widget</h3>
            <p>
              Paste one script tag on your site. The widget is restricted to
              your allowed domains and rate-limited.
            </p>
          </div>
          <div className="card">
            <h3>3. Agents take over</h3>
            <p>
              Escalations land in the inbox with the full conversation history,
              so humans pick up exactly where the bot left off.
            </p>
          </div>
        </div>
      </section>
    </main>
  );
}
