import "server-only";

const BASE_URL = process.env.DUNKAPI_BASE_URL || "https://mcp.dunkapi.com";
const API_KEY = process.env.DUNKAPI_API_KEY;

async function dunkPost(tool: string, body: Record<string, unknown>) {
  if (!API_KEY) throw new Error("Missing DUNKAPI_API_KEY. Add it to your server environment.");
  const response = await fetch(`${BASE_URL}/v1/${tool}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": API_KEY, Accept: "application/json" },
    body: JSON.stringify(body),
    cache: "no-store",
  });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = payload?.message || payload?.error || `DunkAPI returned HTTP ${response.status}`;
    throw new Error(String(message));
  }
  return payload?.data ?? payload;
}

export type PropRecord = {
  id: string; player: string; playerId?: string; team: string; opponent?: string;
  market: string; line: number; overOdds?: number; underOdds?: number;
  gameDate?: string; bookmaker?: string;
  hitRates: { l5?: number; l10?: number; l20?: number };
  hits: { l5?: number; l10?: number; l20?: number }; samples: { l5?: number; l10?: number; l20?: number }; source: string;
};

const MARKETS: Record<string,string> = {
  points: "player_points", rebounds: "player_rebounds", assists: "player_assists",
  threes: "player_threes", pra: "player_points_rebounds_assists",
  steals: "player_steals", blocks: "player_blocks",
};

function num(v: unknown): number | undefined {
  if (typeof v === "number" && Number.isFinite(v)) return v;
  if (typeof v === "string" && v.trim() && Number.isFinite(Number(v))) return Number(v);
  return undefined;
}
function arrFrom(payload: any, keys: string[]): any[] {
  if (Array.isArray(payload)) return payload;
  for (const key of keys) if (Array.isArray(payload?.[key])) return payload[key];
  return [];
}
function rateFromHistory(history: any[], side: "over"|"under") {
  // Use DunkAPI's graded historical result for each game's own closing line.
  // Pushes are excluded from the denominator.
  const graded = history.filter(row => row?.result === "over" || row?.result === "under");
  const rates: {l5?:number;l10?:number;l20?:number} = {};
  const hits: {l5?:number;l10?:number;l20?:number} = {};
  const samples: {l5?:number;l10?:number;l20?:number} = {};
  for (const n of [5,10,20]) {
    const sample = graded.slice(-n);
    if (sample.length) {
      const wins = sample.filter(row => row.result === side).length;
      const key = `l${n}` as "l5"|"l10"|"l20";
      rates[key] = Math.round(wins/sample.length*1000)/10;
      hits[key] = wins;
      samples[key] = sample.length;
    }
  }
  return {hitRates:rates,hits,samples};
}

export async function getProps(params: { date?: string; market?: string; bookmaker?: string; side?: "over"|"under" }) {
  const scheduleData = await dunkPost("get_schedule", { days: 2, league: "nba" });
  const games = arrFrom(scheduleData, ["games","schedule","events"]);
  const market = MARKETS[params.market || "points"] || params.market || "player_points";
  const selectedGames = games.filter((g: any) => g.status === "scheduled" || g.status === "in_progress").slice(0, 2);
  const propResults = await Promise.all(selectedGames.map(async (game: any) => {
    const gameId = String(game.game_id ?? game.id ?? "");
    if (!gameId) return [];
    const data = await dunkPost("get_player_props", {
      game_id: gameId, market, league: "nba",
      bookmaker: params.bookmaker || undefined, limit: 500, estimate_only: false,
    });
    return arrFrom(data, ["props","player_props","results"]);
  }));
  const rawProps = propResults.flat();
  // DunkAPI returns a row per sportsbook. Collapse those into one consensus row per player/market.
  const groups = new Map<string, any[]>();
  for (const raw of rawProps) {
    const key = [raw.player_id, raw.player_name, raw.market].join("|");
    groups.set(key, [...(groups.get(key) || []), raw]);
  }
  const consensus = [...groups.values()].map((rows: any[]) => {
    const sortedLines = rows.map(r => Number(r.line)).filter(Number.isFinite).sort((a,b)=>a-b);
    const mid = Math.floor(sortedLines.length/2);
    const line = sortedLines.length ? (sortedLines.length % 2 ? sortedLines[mid] : (sortedLines[mid-1]+sortedLines[mid])/2) : NaN;
    const bestOver = rows.filter(r=>num(r.over_odds)!==undefined).sort((a,b)=>Number(b.over_odds)-Number(a.over_odds))[0];
    const bestUnder = rows.filter(r=>num(r.under_odds)!==undefined).sort((a,b)=>Number(b.under_odds)-Number(a.under_odds))[0];
    return {...rows[0], line, over_odds:bestOver?.over_odds, under_odds:bestUnder?.under_odds, bookmaker:"Consensus"};
  }).filter(r=>Number.isFinite(r.line)).slice(0,12);

  const props = await Promise.all(consensus.map(async (raw: any, index) => {
    const playerId = raw.player_id ? String(raw.player_id) : "";
    let history: any[] = [];
    if (playerId) {
      try {
        const from = new Date(Date.now() - 45*24*60*60*1000).toISOString().slice(0,10);
        const hist = await dunkPost("get_prop_history", {
          player_id: playerId, market: raw.market || market,
          from_date: from, to_date: params.date || new Date().toISOString().slice(0,10),
          limit: 200,
        });
        history = arrFrom(hist, ["games","history","props","results"]);
      } catch { /* No history means N/A; never fabricate a hit rate. */ }
    }
    const player = String(raw.player_name || raw.player?.name || "Unknown player");
    const computed = rateFromHistory(history, params.side || "over");
    return {
      id: String(`${raw.player_id || player}-${raw.market}-${index}`),
      player, playerId, team: String(raw.team_abbrev || raw.team || ""),
      opponent: String(raw.opponent_abbrev || raw.opponent || ""),
      market: String(raw.market || market), line: Number(raw.line),
      overOdds: num(raw.over_odds), underOdds: num(raw.under_odds),
      gameDate: raw.game_date, bookmaker: "Consensus",
      ...computed, source: "DunkAPI",
    } satisfies PropRecord;
  }));
  return props.filter(p => Number.isFinite(p.line) && p.player !== "Unknown player");
}
