"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Activity, AlertTriangle, ArrowDownRight, ArrowUpRight, Globe2, RefreshCw, Signal } from "lucide-react";
import WorldMap from "@/components/WorldMap";
import SelectedRiskPanel from "@/components/SelectedRiskPanel";
import type { IntelligencePayload, Observation } from "@/lib/contracts";

const empty: IntelligencePayload = {
  status: "unavailable", generatedAt: "", observations: [], news: [], kev: [], markets: [], sources: []
};

export default function HomePage() {
  const [data, setData] = useState<IntelligencePayload>(empty);
  const [selected, setSelected] = useState<Observation | null>(null);
  const [filter, setFilter] = useState<"all" | "earthquake" | "hazard">("all");
  const [busy, setBusy] = useState(true);
  const [hasLoaded, setHasLoaded] = useState(false);
  const [locale, setLocale] = useState<"en" | "ar">("en");
  const [theme, setTheme] = useState<"dark" | "light" | "system">("dark");
  const [lastError, setLastError] = useState(false);

  const refresh = useCallback(async () => {
    setBusy(true);
    try {
      const response = await fetch("/api/overview", { cache: "no-store", signal: AbortSignal.timeout(18000) });
      const body = await response.json() as IntelligencePayload;
      setData(body);
      setLastError(!response.ok || body.status === "unavailable");
    } catch {
      setLastError(true);
      setData(current => ({ ...current, status: "unavailable" }));
    } finally {
      setBusy(false);
      setHasLoaded(true);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, 120000);
    const onVisibility = () => { if (document.visibilityState === "visible") void refresh(); };
    document.addEventListener("visibilitychange", onVisibility);
    return () => { window.clearInterval(timer); document.removeEventListener("visibilitychange", onVisibility); };
  }, [refresh]);

  useEffect(() => {
    const savedLocale = window.localStorage.getItem("fi.locale");
    const savedTheme = window.localStorage.getItem("fi.theme");
    if (savedLocale === "ar" || savedLocale === "en") setLocale(savedLocale);
    else setLocale(navigator.language.toLowerCase().startsWith("ar") ? "ar" : "en");
    if (savedTheme === "dark" || savedTheme === "light" || savedTheme === "system") setTheme(savedTheme);
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
    document.documentElement.dir = locale === "ar" ? "rtl" : "ltr";
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem("fi.locale", locale);
    window.localStorage.setItem("fi.theme", theme);
  }, [locale, theme]);

  const observations = useMemo(
    () => data.observations.filter(item => filter === "all" || item.kind === filter),
    [data.observations, filter]
  );
  const counts = {
    earthquakes: data.observations.filter(item => item.kind === "earthquake").length,
    hazards: data.observations.filter(item => item.kind === "hazard").length
  };
  const sourceSummary = data.sources.length
    ? data.sources.filter(source => source.status === "connected").length + "/" + data.sources.length
    : "—";
  const text = locale === "ar";
  const statusLabel = !hasLoaded
    ? (text ? "جار الاتصال" : "CONNECTING")
    : data.status === "connected"
      ? (text ? "متصل" : "LIVE SOURCES")
      : data.status === "partial"
        ? (text ? "تغطية جزئية" : "PARTIAL COVERAGE")
        : (text ? "غير متاح" : "SOURCE UNAVAILABLE");
  const fmt = (value: string | null) => value
    ? new Intl.DateTimeFormat(text ? "ar-JO" : "en-GB", { dateStyle: "short", timeStyle: "short" }).format(new Date(value))
    : "—";

  return (
    <main className="shell" dir={text ? "rtl" : "ltr"}>
      <header className="topbar">
        <div className="brand"><span className="brand-mark"><Globe2 size={16}/></span><span>FORESIGHT <span style={{color:"var(--cyan)"}}>INTELLIGENCE</span><small style={{display:"block"}}>GLOBAL SITUATION DESK</small></span></div>
        <div className="top-actions">
          <span className={"pill " + (hasLoaded && data.status === "connected" ? "" : "badge warn")}><i className="dot"/>{statusLabel}</span>
          <button className="toolbtn wide" onClick={() => setTheme(theme === "dark" ? "light" : theme === "light" ? "system" : "dark")}>{text ? "المظهر" : "Theme"}: {theme}</button>
          <select className="select" aria-label="Language" value={locale} onChange={event => setLocale(event.target.value as "ar" | "en")}><option value="en">EN</option><option value="ar">عربي</option></select>
          <button className="toolbtn" onClick={() => void refresh()} disabled={busy}><RefreshCw size={13}/></button>
        </div>
      </header>

      <div className="workspace">
        <aside className="panel left-panel">
          <div className="panel-head"><span>{text ? "مراقبة المناطق" : "Zone monitor"}</span><span className="badge">PUBLIC DATA</span></div>
          <section className="panel-section">
            <div className="eyebrow">{text ? "تغطية المصادر" : "Source coverage"}</div>
            <div className="kpi">
              <div className="kpi-card"><div className="kpi-value">{sourceSummary}</div><div className="kpi-label">{text ? "مصادر متاحة" : "providers connected"}</div></div>
              <div className="kpi-card"><div className="kpi-value">{hasLoaded ? data.observations.length : "—"}</div><div className="kpi-label">{text ? "ملاحظات جغرافية" : "geolocated observations"}</div></div>
              <div className="kpi-card"><div className="kpi-value">{hasLoaded ? counts.earthquakes : "—"}</div><div className="kpi-label">USGS events</div></div>
              <div className="kpi-card"><div className="kpi-value">{hasLoaded ? counts.hazards : "—"}</div><div className="kpi-label">NASA EONET</div></div>
            </div>
          </section>
          <section className="panel-section">
            <div className="eyebrow">{text ? "مرشحات الخريطة" : "Map filters"}</div>
            <div style={{display:"flex",gap:6,marginTop:9,flexWrap:"wrap"}}>
              {(["all","earthquake","hazard"] as const).map(item => <button key={item} onClick={() => setFilter(item)} className="toolbtn" style={{borderColor:filter===item?"var(--cyan)":undefined,color:filter===item?"var(--cyan)":undefined}}>{item === "all" ? "All" : item === "earthquake" ? "USGS" : "NASA"}</button>)}
            </div>
          </section>
          <section className="panel-section">
            <div className="eyebrow">{text ? "حالة كل مصدر" : "Provider health"}</div>
            {data.sources.length ? data.sources.map(source => <div className="observation" key={source.id}>
              <div style={{display:"flex",justifyContent:"space-between",gap:6}}><strong className="observation-title">{source.label}</strong><span className={"badge " + (source.status==="connected"?"live":"warn")}>{source.status}</span></div>
              <div className="observation-meta"><span>{source.count === null ? "—" : source.count + " records"}</span><span>{fmt(source.updatedAt)}</span></div>
              {source.error && <div className="observation-meta" style={{color:"var(--amber)"}}>{source.error}</div>}
            </div>) : <div className="empty">{!hasLoaded || busy ? "Checking providers…" : "No provider status available yet."}</div>}
          </section>
        </aside>

        <section className="map-panel" aria-label="Global map workspace">
          <div className="map-head">
            <div className="pill"><i className="dot"/>{text ? "الخريطة العالمية" : "WORLD MAP"}</div>
            <div className="badge">{hasLoaded ? observations.length : "—"} GEO-OBSERVATIONS</div>
          </div>
          <WorldMap observations={observations} onSelect={setSelected}/>
          <div className="map-overlay">
            <div className="eyebrow">{text ? "طبقات موثقة" : "Verified layers"}</div>
            <div className="legend">
              <span className="legend-item"><i className="legend-dot" style={{background:"var(--red)"}}/>USGS</span>
              <span className="legend-item"><i className="legend-dot" style={{background:"var(--amber)"}}/>NASA EONET</span>
            </div>
            <div style={{marginTop:8}}>© OpenStreetMap contributors</div>
          </div>
        </section>

        <aside className="panel right-panel">
          <section>
            <div className="panel-head"><span><AlertTriangle size={13}/> {text ? "التنبيهات" : "Alerts"}</span><span className="badge">{hasLoaded ? data.kev.length : "—"} KEV</span></div>
            <div className="panel-section">
              <div className="eyebrow">{text ? "ثغرات مستغلة معروفة" : "Known exploited vulnerabilities"}</div>
              {data.kev.length ? data.kev.slice(0,8).map(item => <div className="observation" key={item.cveID}>
                <div className="observation-title">{item.cveID} · {item.vulnerabilityName}</div>
                <div className="observation-meta"><span>{item.vendorProject} / {item.product}</span><span>Due {item.dueDate || "not supplied"}</span></div>
              </div>) : <div className="empty">{!hasLoaded ? "Checking CISA KEV…" : data.sources.find(item=>item.id==="cisa")?.status==="unavailable" ? "CISA feed unavailable — no zero-risk inference." : "No KEV records returned."}</div>}
            </div>
          </section>
          <section>
            <div className="panel-head"><span><Activity size={13}/> {text ? "الأسواق" : "Market pulse"}</span><span className="badge">24H</span></div>
            <div className="panel-section">
              {data.markets.length ? data.markets.map(item => <div className="market-row" key={item.symbol}>
                <strong>{item.symbol.replace("USDT","")}</strong>
                <span className={"market-change " + (item.changePercent >= 0 ? "up" : "down")}>{item.changePercent >= 0 ? <ArrowUpRight size={12}/> : <ArrowDownRight size={12}/>} {item.changePercent.toFixed(2)}%</span>
              </div>) : <div className="empty">{!hasLoaded ? "Checking public market feed…" : "Market feed unavailable; no price estimates are fabricated."}</div>}
              <div className="observation-meta" style={{marginTop:8}}>Public percentage movement only; not PI/PFO price, platform revenue or investment advice.</div>
            </div>
          </section>
          <section>
            <div className="panel-head"><span><Signal size={13}/> {text ? "آخر الأخبار" : "Latest headlines"}</span><span className="badge">{hasLoaded ? data.news.length : "—"}</span></div>
            <div className="panel-section">
              {data.news.length ? data.news.slice(0,7).map((item,index) => <div className="observation" key={item.url + index}>
                <a className="observation-title" href={item.url} target="_blank" rel="noopener noreferrer">{item.title}</a>
                <div className="observation-meta"><span>{item.domain}</span><span>{item.publishedAt ?? "Publication time not supplied"}</span></div>
              </div>) : <div className="empty">{!hasLoaded ? "Checking global news feed…" : "News discovery unavailable; no headlines inferred."}</div>}
            </div>
          </section>
        </aside>
      </div>

      {selected && <div style={{position:"fixed",bottom:18,left:18,zIndex:5,width:"min(380px,calc(100vw - 36px))",padding:14,border:"1px solid var(--cyan)",borderRadius:12,background:"rgba(8,16,29,.97)",boxShadow:"0 14px 60px #0008"}}>
        <div style={{display:"flex",justifyContent:"space-between",gap:10}}><strong>{selected.title}</strong><button className="toolbtn" onClick={() => setSelected(null)}>×</button></div>
        <div className="observation-meta"><span>{selected.source}</span><span>{fmt(selected.observedAt)}</span></div>
        <p style={{fontSize:12,lineHeight:1.5,color:"var(--muted)"}}>{selected.detail}</p>
        {selected.sourceUrl && <a href={selected.sourceUrl} target="_blank" rel="noopener noreferrer">Open source record ↗</a>}
        <SelectedRiskPanel selected={selected} observations={data.observations}/>
      </div>}

      <footer className="footer">
        <span>FORESIGHT INTELLIGENCE · SOURCE-ATTRIBUTED OBSERVATIONS</span>
        <span>{busy ? "Refreshing…" : lastError ? "One or more providers unavailable" : "Last refresh " + fmt(data.generatedAt)}</span>
      </footer>
    </main>
  );
}
