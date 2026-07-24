# AI Coach — rules brief + learn user style

**Date:** 2026-07-24  
**Status:** Approved direction A (awaiting user review of this spec)  
**Package:** `@star/phone-games`

## Goal

Opponents play more like people: start cautious/clumsy, get a rules briefing before every match (human + AI), gradually bias toward the human’s habits. Optional host LLM for move choice; if missing or failing, stay on rule-legal heuristics.

## Non-goals

- Perfect imitation or strong play
- Replacing engines / legality checks
- Cloud training or server-side memory (v1 = localStorage)
- Changing Joker (solo) beyond a rules card if already present

## Architecture

```
RulesIntro (UI) ──same copy──► coach.getRulesBrief(gameId)
                                      │
play*Human / settle ──obs──► coach.style memory (localStorage)
                                      │
run*Ai ──► resolveAiAction({ brief, style, legal/heuristic, onChooseAiAction? })
                │                    │
                ├─ host LLM returns action (validated)
                └─ else style-biased heuristic (novice → learned)
```

### Modules (new)

| Path | Role |
|------|------|
| `src/ai/coach/rules.ts` | Short rule briefs per `GameId` (plain text + steps for UI) |
| `src/ai/coach/style.ts` | Load/save style profiles; apply observation updates |
| `src/ai/coach/resolve.ts` | `resolveAiAction` sync+async wrapper |
| `src/ai/coach/observe.ts` | Map game events / human actions → style signals |
| `src/ui/CoachRulesGate.tsx` | Shared pre-game rules card (“知道了，开打”) |
| `src/persist/coach-store.ts` | `phone-games:coach:style:v1` |

Reuse existing `RulesIntro` / `gameRules.tsx` where copy already exists (UNO, Rummikub); add briefs for kitten, radish, splendor, monopoly, flip7, hotel.

## Rules gate (human + AI)

1. Selecting a vs game → setup seats as today → **before** `start*Session`, show `CoachRulesGate` with 4–8 short bullets (win condition + key actions).
2. Confirm → start session; append play-log line: `已交代规则：…` (one-line summary).
3. Same brief string is passed into AI context (`CoachContext.rulesBrief`) for the whole match.
4. Optional: remember “skip rules next time” per `gameId` (like UNO `rules-v1`), but **first match always shows**; subsequent can offer “不再显示” — **v1: always show short card** (fast dismiss) so AI briefing stays honest; add skip-flag in v1.1 if noisy.

**Decision for v1:** Always show a compact rules card each new match (one tap). No multi-step wizard unless game already has one (Rummikub tutorial stays separate).

## Move resolution

```ts
type AiActionRequest = {
  gameId: GameId
  rulesBrief: string
  styleSummary: string
  persona: { id: string; name: string; prompt?: string }
  seatId: string
  // game-specific opaque state + candidate actions or heuristic fallback
  heuristic: () => unknown // concrete action type per game
  describeState?: () => string
}

onChooseAiAction?: (req: AiActionRequest) => Promise<unknown | null>
```

Flow:

1. Build `rulesBrief` + `styleSummary` (human profile for this `gameId`, plus optional persona pocket).
2. If `onChooseAiAction` provided: await with timeout (~2–3s). Validate action with engine `apply*`; on invalid/null/timeout → heuristic.
3. Heuristic path: existing `choose*AiAction`, wrapped by **style bias** + **novice factor**.

Sessions today are sync; v1 options:

- **Preferred:** `resolveAiAction` sync for heuristic; if host hook present, sessions become async (`run*Ai` returns Promise) — update apps with `void`/`await` carefully.
- **Simpler v1.0:** Sync only: style-biased heuristics everywhere; export hook types + document; wire async LLM in GameShelf when hook provided via microtask queue / `play*Human` already can `await runAi`.

**Decision:** Make AI loops async-capable (`run*Ai` / `play*Human` return after awaiting hook). Apps already call play in event handlers — use `void (async () => …)()` or make `act` async. Fallback heuristic always available.

## Style memory (local)

Key: `phone-games:coach:style:v1`

```ts
type StyleProfile = {
  gamesPlayed: number
  /** 0 = timid novice, 1 = fully apply learned prefs */
  confidence: number
  signals: {
    aggression?: number   // 0..1 attack / force cards
    risk?: number         // draw vs skip / hit vs stay
    vetoRate?: number
    handGreed?: number    // keep vs dump cards
    targetRich?: number   // prefer high hand-count targets
  }
  notes?: string[]        // short human-readable crumbs for LLM brief
  updatedAt: string
}

type CoachStore = Record<GameId, StyleProfile>
```

**Novice:** `confidence = min(1, gamesPlayed / 8)` (tunable). Low confidence → prefer draw/safe cards, randomize more, less targeting.

**Observe (coarse, per game):**

| Game | On human action / settle |
|------|---------------------------|
| radish / kitten | skip vs draw; peek before draw; veto use; insert index; attack plays |
| uno | play vs draw; wild timing |
| rummikub | meld vs draw; early dump |
| flip7 | hit vs stay at score bands |
| splendor | take vs buy vs reserve |
| monopoly* | buy vs skip; task accept |
| hotel | aggressive guest fills vs staff |

Only update from **human** seat actions + end-of-match summary. Cap EMA so one wild game doesn’t dominate.

## Host integration

Extend `GameShelfProps` (and pass into each `*App` that runs AI):

- `onChooseAiAction?: (req) => Promise<action | null>`
- Existing `onChooseBanter` unchanged; banter may later read `styleSummary` (optional, not required for v1).

Export coach helpers from `index.ts` so host can build prompts.

## UI

- `CoachRulesGate`: title = game name, bullets, primary CTA「知道了，开打」.
- Insert in each vs `*App` between setup form and `setSession(start…)` (or gate that wraps start).
- Play log first line after start includes rules ack.

## Testing

- Unit: style EMA updates; novice bias changes action distribution with fixed seed.
- Unit: `resolveAiAction` uses heuristic when hook null / returns null / returns illegal.
- Unit: rules brief non-empty for every `GameId` in hub (except library-only).
- Smoke: radish session starts only after gate confirm (component test optional).

## Rollout order (same PR family)

1. coach store + rules briefs + `CoachRulesGate` + `resolveAiAction`
2. Wire all vs sessions/apps + GameShelf hook
3. Per-game observe + style bias in each `*-ai.ts` (thin wrappers)
4. Tests + exports

## Open points (defaults if no reply)

- Always-show rules card each match (v1)
- Novice ramp ≈ 8 games to full confidence
- LLM timeout 3s then heuristic
