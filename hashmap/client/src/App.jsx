
import { useState, useEffect, useRef } from "react";
import axios from "axios";

function useAnimatedCounter(target, duration = 700) {
  const [display, setDisplay] = useState(target);
  const prev = useRef(target);
  useEffect(() => {
    const start = prev.current;
    if (start === target) return;
    const startTime = performance.now();
    const tick = (now) => {
      const p = Math.min((now - startTime) / duration, 1);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(Math.round(start + (target - start) * eased));
      if (p < 1) requestAnimationFrame(tick);
      else prev.current = target;
    };
    requestAnimationFrame(tick);
  }, [target, duration]);
  return display;
}

function formatTTL(seconds) {
  if (seconds < 0) return "Expired";
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

function TechTag({ color, children }) {
  return (
    <span style={{
      display: "inline-flex", alignItems: "center", gap: 4,
      background: color + "18", border: `1px solid ${color}45`, color,
      fontFamily: "'JetBrains Mono',monospace", fontSize: ".6rem", fontWeight: 700,
      padding: "3px 9px", borderRadius: 20, letterSpacing: ".04em", flexShrink: 0,
    }}>{children}</span>
  );
}

export default function App() {
  const [url, setUrl] = useState("");
  const [alias, setAlias] = useState("");
  const [shortUrl, setShortUrl] = useState("");
  const [shortId, setShortId] = useState("");
  const [analytics, setAnalytics] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [isDuplicate, setIsDuplicate] = useState(false);
  const [copied, setCopied] = useState(false);
  const [pulse, setPulse] = useState(false);
  const [eventLog, setEventLog] = useState([]);
  const prevClicks = useRef(0);
  const animatedClicks = useAnimatedCounter(analytics?.totalClicks ?? 0);
  const logRef = useRef(null);

  const addLog = (msg, type = "info") => {
    const time = new Date().toLocaleTimeString("en", { hour12: false });
    setEventLog(prev => [...prev.slice(-12), { msg, type, time, id: Date.now() + Math.random() }]);
  };

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [eventLog]);

  useEffect(() => {
    if (analytics && analytics.totalClicks > prevClicks.current) {
      const diff = analytics.totalClicks - prevClicks.current;
      setPulse(true);
      addLog(`INCR clicks:${shortId}  →  ${analytics.totalClicks}  (+${diff})`, "incr");
      setTimeout(() => setPulse(false), 700);
      prevClicks.current = analytics.totalClicks;
    }
  }, [analytics?.totalClicks]);

  useEffect(() => {
    if (!shortId) return;
    const doFetch = async () => {
      try {
        const res = await axios.get(`http://localhost:3001/analytics/${shortId}`);
        setAnalytics(res.data);
      } catch {}
    };
    doFetch();
    const iv = setInterval(() => { doFetch(); addLog(`GET analytics:${shortId}`, "get"); }, 3000);
    return () => clearInterval(iv);
  }, [shortId]);

  const handleShorten = async () => {
    if (!url.trim()) return;
    setLoading(true); setError(""); setIsDuplicate(false);
    addLog(`POST /shorten  →  checking reverse mapping...`, "post");
    try {
      const res = await axios.post("http://localhost:3001/shorten", {
        originalURL: url,
        customAlias: alias.trim() || undefined,
      });
      setShortUrl(res.data.data);
      setShortId(res.data.shortId);
      if (res.data.duplicate) {
        setIsDuplicate(true);
        addLog(`CACHE HIT  reverse:url  →  "${res.data.shortId}"`, "hit");
      } else {
        addLog(`INCR global_counter  →  Base62  →  "${res.data.shortId}"`, "incr");
        addLog(`SET url:${res.data.shortId}  EX 86400`, "set");
        addLog(`SET reverse:${url.slice(0, 22)}...  EX 86400`, "set");
        addLog(`SET clicks:${res.data.shortId}  0  EX 86400`, "set");
      }
      prevClicks.current = res.data.totalClicks ?? 0;
    } catch (err) {
      setError(err.response?.data?.error || "Something went wrong");
      addLog(`ERR  ${err.response?.data?.error || "request failed"}`, "error");
    } finally { setLoading(false); }
  };

  const ttlPct = analytics ? Math.max(0, Math.min(100, (analytics.expiresInSeconds / 86400) * 100)) : 100;
  const logColors = { info: "#94a3b8", set: "#10b981", get: "#6366f1", incr: "#f59e0b", hit: "#8b5cf6", error: "#ef4444", post: "#3b82f6" };

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@400;600;700&family=DM+Sans:ital,wght@0,400;0,500;0,600;0,700;1,400&display=swap');

        *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }

        :root {
          --bg: #eef2fa;
          --card: #ffffff;
          --surface: #f5f7ff;
          --border: #dde3f5;
          --text: #1a2235;
          --muted: #5a6a85;
          --faint: #94a3b8;
          --purple: #7c3aed;
          --indigo: #6366f1;
          --green: #059669;
          --green-bg: #ecfdf5;
          --green-bd: #6ee7b7;
          --mono: 'JetBrains Mono', monospace;
          --sans: 'DM Sans', sans-serif;
        }

        html { height: 100%; }

        body {
          background: var(--bg);
          color: var(--text);
          font-family: var(--sans);
          min-height: 100vh;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          padding: 2rem 1.5rem;
        }

        body::before {
          content: '';
          position: fixed; inset: 0; pointer-events: none; z-index: 0;
          background-image: radial-gradient(circle, #b8c4e8 1px, transparent 1px);
          background-size: 30px 30px;
          opacity: 0.35;
        }

        /* ── page wrapper ── */
        .page {
          position: relative; z-index: 1;
          width: 100%;
          max-width: 1100px;
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        /* ── header ── */
        .hdr {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 12px;
        }
        .hdr-left h1 {
          font-size: 2.2rem;
          font-weight: 700;
          color: var(--text);
          letter-spacing: -.03em;
          line-height: 1.1;
        }
        .hdr-left h1 em { font-style: normal; color: var(--purple); }
        .hdr-left p { font-size: .88rem; color: var(--muted); margin-top: 3px; }
        .kicker {
          display: inline-flex; align-items: center; gap: 8px;
          background: #ede9fe; border: 1px solid #c4b5fd;
          border-radius: 99px; padding: 7px 16px;
          font-family: var(--mono); font-size: .62rem;
          color: var(--purple); letter-spacing: .07em;
        }
        .kdot {
          width: 7px; height: 7px; border-radius: 50%;
          background: var(--purple);
          animation: blink 1.6s ease-in-out infinite;
        }
        @keyframes blink { 0%,100%{opacity:1} 50%{opacity:.1} }

        /* ── two-col grid ── */
        .main-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 20px;
          align-items: start;
        }

        /* ── shared card ── */
        .card {
          background: var(--card);
          border: 1px solid var(--border);
          border-radius: 20px;
          padding: 2rem;
          box-shadow: 0 2px 6px rgba(0,0,0,.04), 0 10px 30px rgba(99,102,241,.08);
        }
        .ctitle {
          font-family: var(--mono); font-size: .62rem;
          color: var(--faint); letter-spacing: .14em;
          margin-bottom: 1.4rem;
          display: flex; align-items: center; gap: 10px;
        }
        .ctitle::after { content: ''; flex: 1; height: 1px; background: var(--border); }

        /* ── fields ── */
        .field { margin-bottom: 14px; }
        .flabel {
          font-family: var(--mono); font-size: .62rem;
          color: var(--muted); letter-spacing: .1em;
          margin-bottom: 7px;
          display: flex; align-items: center; gap: 8px; flex-wrap: wrap;
        }
        .fhint {
          font-family: var(--sans); font-size: .62rem;
          color: var(--faint); font-weight: 400;
          letter-spacing: 0; font-style: italic;
        }
        .iw {
          display: flex; align-items: center;
          background: var(--surface);
          border: 1.5px solid var(--border);
          border-radius: 11px; overflow: hidden;
          transition: border-color .2s, box-shadow .2s;
        }
        .iw:focus-within {
          border-color: var(--purple);
          box-shadow: 0 0 0 4px rgba(124,58,237,.1);
        }
        input {
          flex: 1; background: transparent; border: none; outline: none;
          color: var(--text); font-family: var(--mono); font-size: .84rem;
          padding: 13px 16px;
        }
        input::placeholder { color: #bfc8dc; }

        /* ── button ── */
        .btn {
          width: 100%; height: 52px; border: none; cursor: pointer;
          border-radius: 11px; font-family: var(--sans);
          font-size: 1rem; font-weight: 600; letter-spacing: .01em;
          background: linear-gradient(135deg, #7c3aed, #6366f1);
          color: #fff; margin-top: 6px;
          transition: opacity .2s, transform .15s, box-shadow .2s;
          position: relative; overflow: hidden;
        }
        .btn:hover:not(:disabled) {
          opacity: .92; transform: translateY(-1px);
          box-shadow: 0 10px 28px rgba(124,58,237,.32);
        }
        .btn:active:not(:disabled) { transform: translateY(0); }
        .btn:disabled { opacity: .45; cursor: not-allowed; }
        .shine {
          position: absolute; inset: 0;
          background: linear-gradient(105deg, transparent 38%, rgba(255,255,255,.2) 50%, transparent 62%);
          animation: shine 3s ease-in-out infinite;
        }
        @keyframes shine { 0%,100%{transform:translateX(-120%)} 60%{transform:translateX(120%)} }

        /* ── error ── */
        .err {
          background: #fef2f2; border: 1px solid #fecaca;
          color: #b91c1c; border-radius: 10px;
          padding: 11px 14px; font-family: var(--mono);
          font-size: .72rem; margin-top: 10px;
        }

        /* ── short url result ── */
        .result-section {
          margin-top: 16px; padding-top: 16px;
          border-top: 1px solid var(--border);
          animation: up .35s cubic-bezier(.16,1,.3,1);
        }
        @keyframes up { from{opacity:0;transform:translateY(10px)} to{opacity:1;transform:translateY(0)} }

        .dup-badge {
          display: inline-flex; align-items: center; gap: 6px;
          background: #ede9fe; border: 1px solid #c4b5fd;
          color: var(--purple); font-family: var(--mono); font-size: .6rem;
          padding: 4px 12px; border-radius: 99px; margin-bottom: 10px;
        }
        .url-row {
          display: flex; align-items: center; gap: 10px;
          background: var(--green-bg);
          border: 1.5px solid var(--green-bd);
          border-radius: 11px; padding: 13px 16px;
        }
        .url-row a {
          flex: 1; color: var(--green);
          font-family: var(--mono); font-size: .82rem;
          text-decoration: none; word-break: break-all; font-weight: 600;
        }
        .url-row a:hover { text-decoration: underline; }
        .cpbtn {
          flex-shrink: 0; background: #fff;
          border: 1.5px solid var(--green-bd); color: var(--green);
          font-family: var(--mono); font-size: .65rem;
          padding: 7px 14px; border-radius: 8px; cursor: pointer; font-weight: 600;
          transition: background .15s, transform .1s;
        }
        .cpbtn:hover { background: var(--green-bg); transform: scale(1.04); }
        .cpbtn.ok { background: var(--green); color: #fff; border-color: var(--green); }

        /* ── right column ── */
        .right-col { display: flex; flex-direction: column; gap: 16px; }

        /* ── stat cards ── */
        .sgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
        .sc {
          background: var(--surface);
          border: 1.5px solid var(--border);
          border-radius: 14px; padding: 18px 20px;
        }
        .slabel {
          font-family: var(--mono); font-size: .6rem;
          color: var(--faint); letter-spacing: .1em;
          margin-bottom: 10px;
          display: flex; align-items: center; justify-content: space-between; gap: 6px;
        }
        .sval {
          font-family: var(--mono); font-size: 2.4rem; font-weight: 700;
          color: var(--text); line-height: 1;
          transition: transform .3s cubic-bezier(.34,1.56,.64,1), color .3s;
        }
        .sval.purple { color: var(--purple); }
        .sval.pulse { transform: scale(1.15); color: var(--purple); }
        .ttltrack {
          height: 5px; background: var(--border);
          border-radius: 4px; margin-top: 12px; overflow: hidden;
        }
        .ttlfill {
          height: 100%; border-radius: 4px;
          background: linear-gradient(90deg, #7c3aed, #6366f1);
          transition: width 1.2s linear;
        }
        .ttlnote {
          font-family: var(--mono); font-size: .56rem;
          color: var(--faint); margin-top: 6px;
        }

        /* placeholder */
        .rplaceholder {
          display: flex; flex-direction: column;
          align-items: center; justify-content: center;
          min-height: 140px; gap: 8px; text-align: center;
          background: var(--surface);
          border: 2px dashed var(--border);
          border-radius: 14px; padding: 24px;
        }
        .rplaceholder .icon { font-size: 2rem; }
        .rplaceholder .pt { font-family: var(--mono); font-size: .7rem; color: var(--muted); }
        .rplaceholder .ps { font-family: var(--mono); font-size: .62rem; color: var(--faint); }

        /* ── redis log ── */
        .logcard {
          background: #0d1117;
          border: 1px solid #1c2333;
          border-radius: 16px; overflow: hidden;
          box-shadow: 0 4px 24px rgba(0,0,0,.2);
        }
        .loghdr {
          display: flex; align-items: center; justify-content: space-between;
          padding: 12px 20px;
          border-bottom: 1px solid #1c2333;
          background: #0d1117;
        }
        .logtitle {
          font-family: var(--mono); font-size: .64rem;
          color: #4a6380; letter-spacing: .1em;
          display: flex; align-items: center; gap: 8px;
        }
        .ldot {
          width: 7px; height: 7px; border-radius: 50%;
          background: #22c55e; animation: blink 1.4s infinite;
        }
        .loghint { font-family: var(--mono); font-size: .56rem; color: #4a6380; }
        .logbody {
          padding: 14px 20px;
          min-height: 100px; max-height: 170px;
          overflow-y: auto;
          display: flex; flex-direction: column; gap: 5px;
        }
        .logbody::-webkit-scrollbar { width: 3px; }
        .logbody::-webkit-scrollbar-thumb { background: #2a3a50; border-radius: 4px; }
        .logrow {
          display: flex; align-items: baseline; gap: 12px;
          animation: fadeIn .22s ease;
        }
        @keyframes fadeIn { from{opacity:0;transform:translateX(-5px)} to{opacity:1;transform:translateX(0)} }
        .logtime { font-family: var(--mono); font-size: .55rem; color: #4d7090; flex-shrink: 0; }
        .logmsg { font-family: var(--mono); font-size: .66rem; word-break: break-all; }
        .logempty { font-family: var(--mono); font-size: .66rem; color: #3d5570; font-style: italic; }

        /* ── tech chips ── */
        .chips {
          display: flex; align-items: center;
          justify-content: center; flex-wrap: wrap; gap: 8px;
        }
        .chip {
          display: inline-flex; align-items: center; gap: 6px;
          background: #fff; border: 1px solid var(--border);
          border-radius: 99px; padding: 6px 14px;
          font-family: var(--mono); font-size: .62rem;
          color: var(--muted); font-weight: 600;
          box-shadow: 0 1px 4px rgba(0,0,0,.05);
          transition: transform .15s, box-shadow .15s;
        }
        .chip:hover { transform: translateY(-1px); box-shadow: 0 4px 12px rgba(0,0,0,.08); }
        .chipdot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; }

        /* ── responsive ── */
        @media (max-width: 820px) {
          body { padding: 1.5rem 1rem; justify-content: flex-start; }
          .main-grid { grid-template-columns: 1fr; }
          .hdr-left h1 { font-size: 1.8rem; }
          .sval { font-size: 2rem; }
        }
        @media (max-width: 480px) {
          .card { padding: 1.4rem; }
          .hdr-left h1 { font-size: 1.6rem; }
          .kicker { font-size: .55rem; padding: 5px 12px; }
          .sgrid { grid-template-columns: 1fr 1fr; }
          .sval { font-size: 1.7rem; }
          .chip { font-size: .56rem; padding: 5px 10px; }
        }
      `}</style>

      <div className="page">

        {/* ── header ── */}
        <div className="hdr">
          <div className="hdr-left">
            <h1>Micro<em>URL</em></h1>
            <p>Redis-powered link shortener · live analytics</p>
          </div>
          <div className="kicker">
            <span className="kdot" />
            portfolio project · url shortener
          </div>
        </div>

        {/* ── two-column ── */}
        <div className="main-grid">

          {/* LEFT — input + result */}
          <div className="card">
            <div className="ctitle">SHORTEN</div>

            <div className="field">
              <div className="flabel">LONG URL</div>
              <div className="iw">
                <input
                  type="text"
                  placeholder="https://your-very-long-url.com/..."
                  value={url}
                  onChange={e => setUrl(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && handleShorten()}
                />
              </div>
            </div>

            <div className="field">
              <div className="flabel">
                CUSTOM ALIAS
                <span className="fhint">optional — auto Base62 if blank</span>
              </div>
              <div className="iw">
                <input
                  type="text"
                  placeholder="my-cool-link"
                  value={alias}
                  onChange={e => setAlias(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && handleShorten()}
                />
              </div>
            </div>

            <button className="btn" onClick={handleShorten} disabled={loading}>
              <div className="shine" />
              {loading ? "Shortening..." : "Shorten URL →"}
            </button>

            {error && <div className="err">⚠ {error}</div>}

            {shortUrl && (
              <div className="result-section">
                {isDuplicate && (
                  <div className="dup-badge">↩ duplicate — existing key returned</div>
                )}
                <div className="flabel" style={{ marginBottom: 8 }}>SHORT LINK</div>
                <div className="url-row">
                  <a href={shortUrl} target="_blank" rel="noreferrer">{shortUrl}</a>
                  <button
                    className={`cpbtn ${copied ? "ok" : ""}`}
                    onClick={() => {
                      navigator.clipboard.writeText(shortUrl);
                      setCopied(true);
                      setTimeout(() => setCopied(false), 2000);
                    }}
                  >
                    {copied ? "✓ copied" : "copy"}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* RIGHT — analytics + log */}
          <div className="right-col">
            <div className="card">
              <div className="ctitle">ANALYTICS</div>
              {analytics ? (
                <div className="sgrid">
                  <div className="sc">
                    <div className="slabel">
                      CLICKS
                      <TechTag color="#d97706">INCR</TechTag>
                    </div>
                    <div className={`sval purple ${pulse ? "pulse" : ""}`}>{animatedClicks}</div>
                  </div>
                  <div className="sc">
                    <div className="slabel">
                      EXPIRES IN
                      <TechTag color="#7c3aed">EX 86400</TechTag>
                    </div>
                    <div className="sval">{formatTTL(analytics.expiresInSeconds)}</div>
                    <div className="ttltrack">
                      <div className="ttlfill" style={{ width: `${ttlPct}%` }} />
                    </div>
                    <div className="ttlnote">Redis TTL · auto-deletes at 0</div>
                  </div>
                </div>
              ) : (
                <div className="rplaceholder">
                  <span className="icon">📊</span>
                  <span className="pt">waiting for a short link...</span>
                  <span className="ps">clicks · TTL · Redis live data</span>
                </div>
              )}
            </div>

            <div className="logcard">
              <div className="loghdr">
                <div className="logtitle">
                  <span className="ldot" />
                  REDIS COMMAND LOG
                </div>
                <span className="loghint">live command stream</span>
              </div>
              <div className="logbody" ref={logRef}>
                {eventLog.length === 0
                  ? <div className="logempty">// shorten a URL to see Redis commands here...</div>
                  : eventLog.map(e => (
                    <div key={e.id} className="logrow">
                      <span className="logtime">{e.time}</span>
                      <span className="logmsg" style={{ color: logColors[e.type] ?? "#94a3b8" }}>{e.msg}</span>
                    </div>
                  ))
                }
              </div>
            </div>
          </div>
        </div>

        {/* ── tech chips ── */}
        <div className="chips">
          {[
            { l: "Redis", c: "#dc2626" },
            { l: "Base62 encode", c: "#d97706" },
            { l: "TTL / EX", c: "#7c3aed" },
            { l: "INCR atomic", c: "#059669" },
            { l: "Reverse mapping", c: "#3b82f6" },
            { l: "Rate limiter", c: "#6366f1" },
            { l: "Duplicate check", c: "#0891b2" },
          ].map(x => (
            <div key={x.l} className="chip">
              <span className="chipdot" style={{ background: x.c }} />
              {x.l}
            </div>
          ))}
        </div>

      </div>
    </>
  );
}