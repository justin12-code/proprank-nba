# PropRank — Vercel-ready NBA props dashboard

A Next.js starter with a server-only DunkAPI integration. The browser calls same-origin `/api/*` routes; the DunkAPI key never enters client-side code.

## Run locally
1. Install Node.js 20+.
2. Copy `.env.example` to `.env.local` and add your private DunkAPI API key.
3. Run `npm install` then `npm run dev`.
4. Open http://localhost:3000.

## Deploy to Vercel
1. Push this folder to a Git repository and import it into Vercel.
2. In **Project → Settings → Environment Variables**, add `DUNKAPI_API_KEY`.
3. Redeploy after adding the variable.

## Live data contract
This integration follows DunkAPI's documented REST pattern: `POST https://mcp.dunkapi.com/v1/{tool}` with the `x-api-key` header and JSON body. REST responses wrap results in `data`.
- `get_schedule`: discovers today's games.
- `get_player_props`: fetches prop lines for each game, market and bookmaker.
- `get_prop_history`: provides historical prop lines alongside results; the dashboard calculates last 5/10/20 hit rates from graded historical rows.
- `get_data_status`: available for checking provider freshness (not currently shown in the UI).

The schedule, props, and history calls consume DunkAPI credits. The free tier is documented as 500 monthly credits. This starter limits the slate to two scheduled games and the board to twelve unique player props per refresh; each player's history is queried for the most recent 45-day window. Even so, a refresh can consume a meaningful share of the monthly allowance. Avoid repeated manual refreshes during development and check current provider pricing before public launch. Prop lines are stored sportsbook snapshots, not a continuously streaming betting feed.

## Important implementation notes
- The DunkAPI REST endpoint requires a tool-specific POST body; this project does not guess a generic `/v1/props` endpoint.
- The exact `get_prop_history` response schema can evolve. The adapter is deliberately isolated in `lib/dunkapi.ts`; verify fields against the docs if DunkAPI changes its contract.
- The leaderboard is ranked by historical hit rate derived from returned historical records, not by a claimed predictive probability.
- If the provider is not configured, returns no data, or fails, the app shows an error/empty state. It does not substitute fake numbers.

## Security
- Never expose the API key in browser code or use `NEXT_PUBLIC_`.
- Never commit `.env.local`.
- API requests are made server-side only.
- Before public launch, consider user/IP rate limiting, provider credit budgeting, and monitoring.
- PropRank is an informational stats tool, not betting advice.
