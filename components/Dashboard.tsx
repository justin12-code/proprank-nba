 "use client";
import { useEffect, useMemo, useState } from "react";

type Prop = {
  id: string; player: string; team: string; opponent?: string; market: string; line: number;
  overOdds?: number; underOdds?: number; gameDate?: string;
  hitRates: { l5?: number; l10?: number; l20?: number };
  hits: { l5?: number; l10?: number; l20?: number }; samples: { l5?: number; l10?: number; l20?: number }; source: string;
};
type ApiResponse = { props?: Prop[]; error?: string; fetchedAt?: string; source?: string };

export default function Dashboard() {
  const [props, setProps] = useState<Prop[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState("");
  const [market, setMarket] = useState("points");
  const [period, setPeriod] = useState<"l5"|"l10"|"l20">("l10");
  const [direction, setDirection] = useState("over");
  const [sort, setSort] = useState("rate");
  const [updated, setUpdated] = useState("");

  async function load() {
    setLoading(true); setError("");
    try {
      const qs = new URLSearchParams();
      qs.set("market", market);
      qs.set("side", direction);
      const res = await fetch(`/api/props?${qs.toString()}`, { cache: "no-store" });
      const data: ApiResponse = await res.json();
      if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
      setProps(data.props || []); setUpdated(data.fetchedAt || "");
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load props."); }
    finally { setLoading(false); }
  }
  useEffect(() => { load(); }, [market, direction]);

  const filtered = useMemo(() => {
    const rows = props.filter(p => `${p.player} ${p.team} ${p.opponent || ""}`.toLowerCase().includes(query.toLowerCase()));
    rows.sort((a,b) => {
      const ar = a.hitRates[period] ?? -1, br = b.hitRates[period] ?? -1;
      if (sort === "rate") return br-ar;
      if (sort === "low") return ar-br;
      return a.player.localeCompare(b.player);
    });
    return rows;
  }, [props, query, period, sort]);
  const rates = filtered.map(p => p.hitRates[period]).filter((n): n is number => typeof n === "number");
  const avg = rates.length ? rates.reduce((a,b)=>a+b,0)/rates.length : null;
  const best = filtered.find(p => typeof p.hitRates[period] === "number");

  return <main className="shell">
    <header className="topbar"><a className="brand" href="#"><span className="brandIcon">🏀</span><span>Prop<span className="blue">Rank</span></span></a><div className="topright"><span className="liveDot"/> DUNKAPI DATA <span className="dateTag">NBA PROPS</span></div></header>
    <section className="hero"><div className="eyebrow">DATA-DRIVEN PLAYER PROP RESEARCH</div><h1>Find the edge in<br/><span>every matchup.</span></h1><p>Rank NBA player props by historical hit rates, compare markets, and explore recent performance. Consensus sportsbook lines and recent historical hit rates. Historical results are descriptive—not a guarantee of future outcomes.</p></section>
    <section className="stats">
      <div className="stat"><small>PROPS MATCHING FILTERS</small><strong>{loading ? "—" : filtered.length}</strong><em>Current board</em></div>
      <div className="stat"><small>AVERAGE HIT RATE</small><strong>{avg === null ? "—" : `${avg.toFixed(1)}%`}</strong><em>Available records</em></div>
      <div className="stat"><small>TOP HIT RATE</small><strong>{best?.hitRates[period] == null ? "—" : `${best.hitRates[period]}%`}</strong><em>{best?.player || "No data yet"}</em></div>
      <div className="stat"><small>DATA PROVIDER</small><strong className="provider">DunkAPI</strong><em>{updated ? `Updated ${new Date(updated).toLocaleTimeString()}` : "Awaiting connection"}</em></div>
    </section>
    <section className="board">
      <div className="boardHead"><div><div className="eyebrow">THE LEADERBOARD</div><h2>Player prop rankings</h2></div><button className="refresh" onClick={load} disabled={loading}>{loading ? "Loading…" : "↻ Refresh data"}</button></div>
      <div className="filters">
        <input aria-label="Search player" placeholder="Search player, team…" value={query} onChange={e=>setQuery(e.target.value)}/>
        <select aria-label="Market" value={market} onChange={e=>setMarket(e.target.value)}><option value="points">Points</option><option value="rebounds">Rebounds</option><option value="assists">Assists</option><option value="threes">3-pointers</option><option value="pra">PRA</option><option value="steals">Steals</option><option value="blocks">Blocks</option></select>
        <select aria-label="Sample period" value={period} onChange={e=>setPeriod(e.target.value as any)}><option value="l5">Last 5 games</option><option value="l10">Last 10 games</option><option value="l20">Last 20 games</option></select>
        <select aria-label="Direction" value={direction} onChange={e=>setDirection(e.target.value)}><option value="over">Over props</option><option value="under">Under props</option></select>
        <select aria-label="Sort" value={sort} onChange={e=>setSort(e.target.value)}><option value="rate">Highest hit rate</option><option value="low">Lowest hit rate</option><option value="name">Player name</option></select>
      </div>
      {error ? <div className="error"><b>Could not load live prop data</b><p>{error}</p><small>Check your Vercel environment variables and DunkAPI endpoint configuration. No demo values are being substituted.</small><button onClick={load}>Try again</button></div> :
      <div className="tableWrap"><table><thead><tr><th>RANK</th><th>PLAYER</th><th>MARKET</th><th>LINE</th><th>{direction.toUpperCase()} HIT RATE</th><th>HITS</th><th>OPPONENT</th></tr></thead><tbody>
      {filtered.map((p,i) => {
        const rate = p.hitRates[period], hits = p.hits[period];
        return <tr key={p.id}><td className="rank">#{i+1}</td><td><div className="player"><span className="avatar">{p.team?.slice(0,3) || "NBA"}</span><span><b>{p.player}</b><small>{p.team}</small></span></div></td><td><span className="market">{p.market}</span></td><td>{p.line}</td><td>{rate == null ? <span className="muted">N/A</span> : <><b className={rate>=65?"green":""}>{rate.toFixed(1)}%</b><div className="meter"><i style={{width:`${Math.max(0,Math.min(100,rate))}%`}}/></div></>}</td><td>{hits == null ? "—" : `${hits}/${p.samples?.[period] ?? "—"}`}</td><td>{p.opponent || "—"}</td></tr>
      })}</tbody></table>{!loading && !filtered.length && <div className="empty">No props found for these filters.</div>}</div>}
      <div className="footnote">Hit rate is the share of recent games graded over/under against each game’s own closing line; pushes are excluded. Sample size is shown beside each hit count. Today’s line is the median across returned books.</div>
    </section>
    <section className="lower"><article><span className="lowerIcon">◷</span><div><b>Recent sample windows</b><p>Compare last 5, 10, and 20 games. A short hot streak can be noisy—use multiple windows for context.</p></div></article><article><span className="lowerIcon">⌁</span><div><b>Provider-connected, not guessed</b><p>PropRank displays API-sourced records only. If the API is not configured or returns an error, the dashboard tells you instead of inventing numbers.</p></div></article></section>
    <footer>PROPRANK · INDEPENDENT ANALYTICS · NOT AFFILIATED WITH THE NBA · NOT BETTING ADVICE</footer>
  </main>;
}
