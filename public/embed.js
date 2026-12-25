/* AI Customer Support Assistant — embeddable chat widget.
 * Usage: <script src="https://your-app.vercel.app/embed.js"
 *           data-widget-key="YOUR_KEY" async></script>
 */
(function () {
  "use strict";
  var script = document.currentScript;
  var widgetKey = script && script.getAttribute("data-widget-key");
  if (!widgetKey) return;
  var base = script.src.replace(/\/embed\.js.*$/, "");
  var domain = window.location.hostname;

  var visitorId =
    localStorage.getItem("acs_visitor") ||
    (function () {
      var id = "v_" + Math.random().toString(36).slice(2) + Date.now().toString(36);
      localStorage.setItem("acs_visitor", id);
      return id;
    })();

  var state = { conversationId: null, botName: "Support", lastMessageId: null };

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  var btn = el("button", "", "💬");
  btn.style.cssText =
    "position:fixed;bottom:20px;right:20px;width:56px;height:56px;border-radius:50%;" +
    "border:none;background:linear-gradient(135deg,#4f8cff,#7c5cff);color:#fff;" +
    "font-size:24px;cursor:pointer;z-index:999999;box-shadow:0 6px 20px rgba(0,0,0,.3)";
  document.body.appendChild(btn);

  var panel = el("div", "");
  panel.style.cssText =
    "position:fixed;bottom:88px;right:20px;width:360px;max-width:calc(100vw - 40px);" +
    "height:480px;max-height:calc(100vh - 120px);background:#0b0f17;color:#e8eef8;" +
    "border:1px solid #1f2c44;border-radius:16px;display:none;flex-direction:column;" +
    "z-index:999999;overflow:hidden;font-family:system-ui,sans-serif;box-shadow:0 12px 40px rgba(0,0,0,.45)";
  document.body.appendChild(panel);

  var header = el("div", "", state.botName + " — AI support");
  header.style.cssText =
    "padding:14px 16px;background:#101827;border-bottom:1px solid #1f2c44;font-weight:700;font-size:14px";
  panel.appendChild(header);

  var log = el("div", "");
  log.style.cssText = "flex:1;overflow-y:auto;padding:14px;display:flex;flex-direction:column;gap:10px";
  panel.appendChild(log);

  var form = el("form", "");
  form.style.cssText = "display:flex;gap:8px;padding:12px;border-top:1px solid #1f2c44";
  var input = el("input", "");
  input.placeholder = "Type your question…";
  input.style.cssText =
    "flex:1;padding:10px 12px;border-radius:10px;border:1px solid #1f2c44;background:#101827;color:#e8eef8;outline:none";
  var send = el("button", "", "Send");
  send.style.cssText =
    "padding:10px 16px;border-radius:10px;border:none;background:linear-gradient(135deg,#4f8cff,#7c5cff);color:#fff;font-weight:700;cursor:pointer";
  form.appendChild(input);
  form.appendChild(send);
  panel.appendChild(form);

  function bubble(who, text) {
    var b = el("div", "");
    b.style.cssText =
      "max-width:85%;padding:10px 12px;border-radius:12px;font-size:14px;white-space:pre-wrap;" +
      (who === "visitor"
        ? "background:#101827;align-self:flex-end"
        : "background:rgba(79,140,255,.16);align-self:flex-start");
    b.textContent = text;
    log.appendChild(b);
    log.scrollTop = log.scrollHeight;
    return b;
  }

  btn.addEventListener("click", function () {
    var open = panel.style.display !== "flex";
    panel.style.display = open ? "flex" : "none";
    if (open && !state.loaded) {
      state.loaded = true;
      fetch(base + "/api/widget/config?widgetKey=" + encodeURIComponent(widgetKey) + "&domain=" + encodeURIComponent(domain))
        .then(function (r) {
          if (!r.ok) throw new Error("config failed");
          return r.json();
        })
        .then(function (cfg) {
          state.botName = cfg.botName || state.botName;
          header.textContent = state.botName + " — AI support";
          bubble("bot", "Hi! Ask me anything about our products or policies.");
        })
        .catch(function () {
          bubble("bot", "Sorry, the assistant is unavailable right now.");
        });
    }
  });

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var text = input.value.trim();
    if (!text) return;
    bubble("visitor", text);
    input.value = "";
    var pending = bubble("bot", "Thinking…");
    fetch(base + "/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        widgetKey: widgetKey,
        domain: domain,
        message: text,
        conversationId: state.conversationId,
        visitorId: visitorId,
      }),
    })
      .then(function (r) {
        state.conversationId = r.headers.get("x-conversation-id") || state.conversationId;
        return r.text();
      })
      .then(function (answer) {
        pending.textContent = answer;
        log.scrollTop = log.scrollHeight;
      })
      .catch(function () {
        pending.textContent = "Something went wrong. Please try again.";
      });
  });
})();
