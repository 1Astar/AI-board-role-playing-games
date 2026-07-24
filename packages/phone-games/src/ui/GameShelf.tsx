import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react'
import type { BanterMode, Persona, SeatDraft } from '../session/personas'
import { DEFAULT_PERSONAS } from '../session/personas'
import type { SaveStore } from '../persist/save-store'
import { createLocalSaveStore } from '../persist/save-store'
import {
  fromSavedGame,
  persistSession,
  runAiUntilHumanOrEnd,
  startSession,
  type TableSession,
} from '../session/table-session'
import { RummikubTable } from './RummikubTable'
import { DealIntro } from './DealIntro'
import { hasFinishedTutorial } from './TutorialWizard'
import { theme, ensureGameFonts } from './theme'
import { GameHub, type GameId } from './GameHub'
import { UnoApp } from './UnoApp'
import { JokerApp } from './JokerApp'
import { KittenApp } from './KittenApp'
import { SplendorApp } from './SplendorApp'
import { MonopolyApp } from './MonopolyApp'
import { Flip7App } from './Flip7App'
import { HotelApp } from './HotelApp'
import { RadishApp } from './RadishApp'
import { CarcassonneApp } from './CarcassonneApp'
import { MachiApp } from './MachiApp'
import { WondersDuelApp } from './WondersDuelApp'
import { BurgundyApp } from './BurgundyApp'
import { DetroitApp } from './DetroitApp'
import { PersonaPanel } from './PersonaPanel'
import { GameLibraryPanel } from './GameLibraryPanel'
import { getPoints, settleMatchPoints, type SettleResult } from '../persist/points'
import { settleSeatsFromRummikub } from '../persist/settle-seats'
import { MatchSettlePanel } from './MatchSettlePanel'
import { BegPointsBar } from './BegPointsBar'
import { CoachRulesGate } from './CoachRulesGate'
import { getRuleSteps, type AiActionRequest } from '../ai/coach'

const fallbackLocalStore = createLocalSaveStore()

export type GameShelfProps = {
  /**
   * Host-provided personas. Not shipped in the package — inject from the host app.
   */
  personas?: Persona[]
  humanSeat?: { displayName?: string; personaId?: string }
  defaultSeatCount?: number
  /** Prefill AI seat persona ids (empty string / omit = random at deal). */
  defaultAiPersonaIds?: string[]
  saveStore?: SaveStore
  slotId?: string
  onBanter?: (seatId: string, text: string, persona?: Persona) => void
  onChooseBanter?: (ctx: {
    seatId: string
    persona: Persona
    candidates: string[]
  }) => Promise<string | null>
  onChooseAiAction?: <TAction = unknown>(
    req: AiActionRequest<TAction>,
  ) => Promise<TAction | null>
  onLocalPersonasChange?: (personas: Persona[]) => void
}

type Phase = 'lobby' | 'dealing' | 'playing'

const BANTER_OPTS: { id: BanterMode; label: string; hint: string }[] = [
  { id: 'auto', label: '自动', hint: '自己吐槽' },
  { id: 'choose', label: '自选', hint: '可选闭嘴' },
  { id: 'silent', label: '沉默', hint: '只出牌' },
]

export function GameShelf(props: GameShelfProps) {
  const {
    personas = [],
    humanSeat,
    defaultSeatCount = 2,
    defaultAiPersonaIds = [],
    saveStore: saveStoreProp,
    slotId = 'rummikub:default',
    onBanter,
    onChooseBanter,
    onChooseAiAction,
    onLocalPersonasChange,
  } = props

  const saveStore = saveStoreProp ?? fallbackLocalStore
  const [localPersonas, setLocalPersonas] = useState<Persona[]>([])
  const hostAndLocal = useMemo(() => [...personas, ...localPersonas], [personas, localPersonas])
  const catalog = useMemo(() => mergePersonas(hostAndLocal), [hostAndLocal])

  const [seatCount, setSeatCount] = useState(defaultSeatCount)
  const [aiPicks, setAiPicks] = useState<string[]>(() => {
    const need = Math.max(0, defaultSeatCount - 1)
    return Array.from({ length: need }, (_, i) => defaultAiPersonaIds[i] ?? '')
  })
  const [banterModes, setBanterModes] = useState<Record<string, BanterMode>>({})
  const [promptEdits, setPromptEdits] = useState<Record<string, string>>({})
  const [phase, setPhase] = useState<Phase>('lobby')
  const [session, setSession] = useState<TableSession | null>(null)
  const [saves, setSaves] = useState<Awaited<ReturnType<SaveStore['list']>>>([])
  const [busy, setBusy] = useState(false)
  const [tableTutorial, setTableTutorial] = useState(false)
  const [activeGame, setActiveGame] = useState<GameId | null>(null)
  const [hubScreen, setHubScreen] = useState<'games' | 'personas' | 'library'>('games')
  const [pointsTotal, setPointsTotal] = useState(() => getPoints().total)
  const [settleResult, setSettleResult] = useState<SettleResult | null>(null)
  const [begHint, setBegHint] = useState<string | null>(null)
  const [rulesReady, setRulesReady] = useState(false)

  function refreshPoints() {
    setPointsTotal(getPoints().total)
  }

  function setLocals(next: Persona[]) {
    setLocalPersonas(next)
    onLocalPersonasChange?.(next)
  }

  useEffect(() => {
    ensureGameFonts()
  }, [])

  useEffect(() => {
    setAiPicks((prev) => {
      const need = Math.max(0, seatCount - 1)
      if (prev.length === need) return prev
      if (prev.length < need) return [...prev, ...Array(need - prev.length).fill('')]
      return prev.slice(0, need)
    })
  }, [seatCount])

  useEffect(() => {
    let cancelled = false
    void saveStore.list().then((list) => {
      if (!cancelled) setSaves(list)
    })
    return () => {
      cancelled = true
    }
  }, [saveStore, session?.game.id, session?.game.status])

  useEffect(() => {
    if (!session || !onBanter) return
    const last = session.banter[session.banter.length - 1]
    if (!last) return
    const seat = session.seats.find((s) => s.id === last.seatId)
    onBanter(last.seatId, last.text, seat?.persona)
  }, [session?.banter.length, onBanter])

  useEffect(() => {
    if (!session?.pendingBanter || !onChooseBanter) return
    const pending = session.pendingBanter
    const seat = session.seats.find((s) => s.id === pending.seatId)
    if (!seat) return
    let cancelled = false
    void onChooseBanter({
      seatId: pending.seatId,
      persona: seat.persona,
      candidates: pending.candidates,
    }).then(async (text) => {
      if (cancelled) return
      const { resolvePendingBanter } = await import('../session/table-session')
      setSession((cur) => {
        if (!cur?.pendingBanter) return cur
        void resolvePendingBanter(cur, text, { onChooseAiAction }).then((next) => {
          setSession(next)
          void persistSession(saveStore, next, slotId).catch(() => undefined)
        })
        return cur
      })
    })
    return () => {
      cancelled = true
    }
  }, [
    session?.pendingBanter &&
      `${session.pendingBanter.seatId}:${session.pendingBanter.event.type}:${session.banter.length}`,
    onChooseBanter,
    onChooseAiAction,
  ])

  function buildDrafts(): SeatDraft[] {
    const drafts: SeatDraft[] = [
      { kind: 'human', displayName: humanSeat?.displayName ?? '你', personaId: humanSeat?.personaId },
    ]
    for (let i = 0; i < seatCount - 1; i++) {
      drafts.push({ kind: 'ai', personaId: aiPicks[i] || undefined })
    }
    return drafts
  }

  function decoratePersonas(list: Persona[]): Persona[] {
    return list.map((p) => {
      const edited = promptEdits[p.id]
      const mode = banterModes[p.id]
      return {
        ...p,
        prompt: edited === undefined ? p.prompt : edited,
        banterMode: mode ?? p.banterMode ?? 'auto',
      }
    })
  }

  async function beginDeal(opts?: { withTutorial?: boolean }) {
    if (busy) return
    setBusy(true)
    try {
      const wantTutorial = opts?.withTutorial ?? !hasFinishedTutorial()
      const next = startSession({
        seatDrafts: buildDrafts(),
        personas: decoratePersonas(catalog),
        seed: `play-${Date.now()}`,
      })
      setSession(next)
      setTableTutorial(wantTutorial)
      setPhase('dealing')
      await persistSession(saveStore, next, slotId).catch(() => undefined)
      setSaves(await saveStore.list().catch(() => []))
    } finally {
      setBusy(false)
    }
  }

  function requestStart() {
    if (!rulesReady) return
    void beginDeal()
  }

  function requestTutorial() {
    if (!rulesReady) return
    void beginDeal({ withTutorial: true })
  }

  async function continueSave() {
    if (busy) return
    setBusy(true)
    try {
      const saved = await saveStore.load(slotId)
      if (!saved) return
      setTableTutorial(false)
      const next = await runAiUntilHumanOrEnd(fromSavedGame(saved), 12, { onChooseAiAction })
      setSession(next)
      setPhase('playing')
    } finally {
      setBusy(false)
    }
  }

  async function onChange(next: TableSession) {
    setSession(next)
    await persistSession(saveStore, next, slotId).catch(() => undefined)
    if (next.game.status === 'finished') {
      const result = settleMatchPoints({
        gameId: next.game.id,
        gameLabel: '拉密',
        seats: settleSeatsFromRummikub(next),
      })
      if (result) setSettleResult(result)
      refreshPoints()
    }
  }

  if (!activeGame) {
    return (
      <Shell>
        {hubScreen === 'personas' ? (
          <PersonaPanel
            hostPersonas={personas}
            localPersonas={localPersonas}
            onAddLocal={(p) => setLocals([...localPersonas, p])}
            onRemoveLocal={(id) => setLocals(localPersonas.filter((x) => x.id !== id))}
            onClose={() => setHubScreen('games')}
          />
        ) : hubScreen === 'library' ? (
          <GameLibraryPanel onClose={() => setHubScreen('games')} />
        ) : (
          <>
            <GameHub
              hostPersonaCount={personas.length}
              localPersonaCount={localPersonas.length}
              hostNames={personas.map((p) => p.name)}
              onManagePersonas={() => setHubScreen('personas')}
              onOpenLibrary={() => setHubScreen('library')}
              onSelect={setActiveGame}
              points={pointsTotal}
            />
            <BegPointsBar
              humanTotal={pointsTotal}
              personas={catalog}
              onDone={(nextTotal, message) => {
                setPointsTotal(nextTotal)
                setBegHint(message)
              }}
            />
            {begHint && (
              <div style={{ marginTop: 8, fontSize: 12, color: 'rgba(244,239,230,0.8)' }}>{begHint}</div>
            )}
          </>
        )}
      </Shell>
    )
  }

  if (activeGame === 'uno') {
    return (
      <Shell>
        <div style={{ position: 'relative', height: '100%', minHeight: 0 }}>
          <UnoApp
            personas={hostAndLocal}
            humanSeat={humanSeat}
            defaultSeatCount={defaultSeatCount}
            onChooseAiAction={onChooseAiAction}
            onSettled={(result) => {
              setSettleResult(result)
              refreshPoints()
            }}
            onBack={() => {
              setSettleResult(null)
              refreshPoints()
              setActiveGame(null)
            }}
          />
          {settleResult && (
            <MatchSettlePanel result={settleResult} onClose={() => setSettleResult(null)} />
          )}
        </div>
      </Shell>
    )
  }

  if (activeGame === 'joker') {
    return (
      <Shell>
        <JokerApp
          onSettled={() => refreshPoints()}
          onBack={() => {
            refreshPoints()
            setActiveGame(null)
          }}
        />
      </Shell>
    )
  }

  if (activeGame === 'kitten') {
    return (
      <Shell>
        <KittenApp
          personas={hostAndLocal}
          humanSeat={humanSeat}
          defaultSeatCount={defaultSeatCount}
          onChooseAiAction={onChooseAiAction}
          onSettled={() => refreshPoints()}
          onBack={() => {
            refreshPoints()
            setActiveGame(null)
          }}
        />
      </Shell>
    )
  }

  if (activeGame === 'splendor') {
    return (
      <Shell>
        <SplendorApp
          personas={hostAndLocal}
          humanSeat={humanSeat}
          defaultSeatCount={defaultSeatCount}
          onChooseAiAction={onChooseAiAction}
          onSettled={() => refreshPoints()}
          onBack={() => {
            refreshPoints()
            setActiveGame(null)
          }}
        />
      </Shell>
    )
  }

  if (activeGame === 'monopoly' || activeGame === 'monopolySpicy') {
    return (
      <Shell>
        <MonopolyApp
          personas={hostAndLocal}
          humanSeat={humanSeat}
          forcedMode={activeGame === 'monopolySpicy' ? 'spicy' : 'normal'}
          onChooseAiAction={onChooseAiAction}
          onSettled={() => refreshPoints()}
          onBack={() => {
            refreshPoints()
            setActiveGame(null)
          }}
        />
      </Shell>
    )
  }

  if (activeGame === 'flip7') {
    return (
      <Shell>
        <Flip7App
          personas={hostAndLocal}
          humanSeat={humanSeat}
          defaultSeatCount={defaultSeatCount}
          onChooseAiAction={onChooseAiAction}
          onSettled={() => refreshPoints()}
          onBack={() => {
            refreshPoints()
            setActiveGame(null)
          }}
        />
      </Shell>
    )
  }

  if (activeGame === 'hotel') {
    return (
      <Shell>
        <HotelApp
          personas={hostAndLocal}
          humanSeat={humanSeat}
          defaultSeatCount={defaultSeatCount}
          onChooseAiAction={onChooseAiAction}
          onSettled={() => refreshPoints()}
          onBack={() => {
            refreshPoints()
            setActiveGame(null)
          }}
        />
      </Shell>
    )
  }

  if (activeGame === 'radish') {
    return (
      <Shell>
        <RadishApp
          personas={hostAndLocal}
          humanSeat={humanSeat}
          defaultSeatCount={defaultSeatCount}
          onChooseAiAction={onChooseAiAction}
          onSettled={() => refreshPoints()}
          onBack={() => {
            refreshPoints()
            setActiveGame(null)
          }}
        />
      </Shell>
    )
  }

  if (activeGame === 'carcassonne') {
    return (
      <Shell>
        <CarcassonneApp
          personas={hostAndLocal}
          humanSeat={humanSeat}
          defaultSeatCount={defaultSeatCount}
          onChooseAiAction={onChooseAiAction}
          onSettled={() => refreshPoints()}
          onBack={() => {
            refreshPoints()
            setActiveGame(null)
          }}
        />
      </Shell>
    )
  }

  if (activeGame === 'machi') {
    return (
      <Shell>
        <MachiApp
          personas={hostAndLocal}
          humanSeat={humanSeat}
          defaultSeatCount={defaultSeatCount}
          onChooseAiAction={onChooseAiAction}
          onSettled={() => refreshPoints()}
          onBack={() => {
            refreshPoints()
            setActiveGame(null)
          }}
        />
      </Shell>
    )
  }

  if (activeGame === 'wondersDuel') {
    return (
      <Shell>
        <WondersDuelApp
          personas={hostAndLocal}
          humanSeat={humanSeat}
          onChooseAiAction={onChooseAiAction}
          onSettled={() => refreshPoints()}
          onBack={() => {
            refreshPoints()
            setActiveGame(null)
          }}
        />
      </Shell>
    )
  }

  if (activeGame === 'burgundy') {
    return (
      <Shell>
        <BurgundyApp
          personas={hostAndLocal}
          humanSeat={humanSeat}
          defaultSeatCount={defaultSeatCount}
          onChooseAiAction={onChooseAiAction}
          onSettled={() => refreshPoints()}
          onBack={() => {
            refreshPoints()
            setActiveGame(null)
          }}
        />
      </Shell>
    )
  }

  if (activeGame === 'detroit') {
    return (
      <Shell>
        <DetroitApp
          personas={hostAndLocal}
          humanSeat={humanSeat}
          onChooseAiAction={onChooseAiAction}
          onBack={() => {
            setActiveGame(null)
          }}
        />
      </Shell>
    )
  }

  if (phase === 'dealing' && session) {
    return (
      <Shell>
        <DealIntro seats={session.seats} onDone={() => setPhase('playing')} />
      </Shell>
    )
  }

  if (phase === 'playing' && session) {
    return (
      <Shell>
        <div style={{ position: 'relative', height: '100%', minHeight: 0 }}>
          <RummikubTable
            session={session}
            onChange={(n) => void onChange(n)}
            onChooseAiAction={onChooseAiAction}
            showBanterPicker={!onChooseBanter}
            tutorial={tableTutorial}
            onTutorialFinished={() => {
              setTableTutorial(false)
              refreshPoints()
            }}
            onExit={() => {
              setSession(null)
              setTableTutorial(false)
              setSettleResult(null)
              setRulesReady(false)
              refreshPoints()
              setPhase('lobby')
            }}
          />
          {settleResult && (
            <MatchSettlePanel result={settleResult} onClose={() => setSettleResult(null)} />
          )}
        </div>
      </Shell>
    )
  }

  const canContinue = saves.some((s) => s.slotId === slotId)

  return (
    <Shell>
      <button
        type="button"
        style={{
          border: '1px solid rgba(244,239,230,0.28)',
          background: 'rgba(0,0,0,0.18)',
          color: theme.cream,
          borderRadius: 10,
          padding: '8px 12px',
          fontSize: 12,
          cursor: 'pointer',
          fontFamily: theme.fontBody,
          marginBottom: 10,
        }}
        onClick={() => {
          setSession(null)
          setPhase('lobby')
          setRulesReady(false)
          setActiveGame(null)
        }}
      >
        ← 游戏大厅
      </button>
      <header style={{ marginBottom: 18 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6 }}>
          <TileDots />
          <span style={eyebrow}>RUMMIKUB</span>
        </div>
        <h1 style={title}>拉密</h1>
        <p style={subtitle}>选人入座 · 洗牌开局 · 边打边吵</p>
      </header>

      <section style={panel}>
        <div style={panelLabel}>人数</div>
        <div style={{ display: 'flex', gap: 8 }}>
          {[2, 3, 4].map((n) => {
            const on = seatCount === n
            return (
              <button
                key={n}
                type="button"
                onClick={() => setSeatCount(n)}
                style={{
                  ...countChip,
                  background: on ? theme.ink : 'rgba(255,255,255,0.55)',
                  color: on ? theme.cream : theme.ink,
                  borderColor: on ? theme.ink : 'rgba(26,24,20,0.12)',
                }}
              >
                {n} 人
              </button>
            )
          })}
        </div>
      </section>

      <section style={{ ...panel, marginTop: 12 }}>
        <div style={panelLabel}>座位</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <SeatCard
            index={1}
            accent={theme.tile.red}
            title={humanSeat?.displayName ?? '你'}
            meta="人类玩家"
            right={<span style={badgeYou}>YOU</span>}
          />

          {aiPicks.map((pick, i) => {
            const selected = catalog.find((p) => p.id === pick)
            const mode = selected ? (banterModes[selected.id] ?? selected.banterMode ?? 'auto') : 'auto'
            const accent = [theme.tile.blue, theme.tile.yellow, theme.tile.black][i % 3]
            return (
              <SeatCard
                key={i}
                index={i + 2}
                accent={accent}
                title={selected?.name ?? '随机人设'}
                meta={selected?.source ?? (pick ? '已选人设' : '开局时随机匹配')}
              >
                <label style={fieldLabel}>
                  角色
                  <select
                    value={pick}
                    onChange={(e) => {
                      const v = e.target.value
                      setAiPicks((prev) => prev.map((x, idx) => (idx === i ? v : x)))
                    }}
                    style={select}
                  >
                    <option value="">随机人设</option>
                    {catalog.map((p) => (
                      <option key={p.id} value={p.id} disabled={aiPicks.includes(p.id) && p.id !== pick}>
                        {p.name}
                        {p.source ? ` · ${p.source}` : ''}
                      </option>
                    ))}
                  </select>
                </label>

                {selected && (
                  <>
                    <div style={{ marginTop: 10 }}>
                      <div style={fieldLabel}>说话方式</div>
                      <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                        {BANTER_OPTS.map((opt) => {
                          const on = mode === opt.id
                          return (
                            <button
                              key={opt.id}
                              type="button"
                              title={opt.hint}
                              onClick={() =>
                                setBanterModes((prev) => ({ ...prev, [selected.id]: opt.id }))
                              }
                              style={{
                                ...modeChip,
                                background: on ? theme.feltDeep : 'rgba(255,255,255,0.7)',
                                color: on ? theme.cream : theme.inkMuted,
                                borderColor: on ? theme.feltDeep : 'rgba(26,24,20,0.1)',
                              }}
                            >
                              {opt.label}
                            </button>
                          )
                        })}
                      </div>
                    </div>
                    <label style={{ ...fieldLabel, marginTop: 10, display: 'block' }}>
                      人物 prompt
                      <textarea
                        value={promptEdits[selected.id] ?? selected.prompt ?? ''}
                        onChange={(e) =>
                          setPromptEdits((prev) => ({ ...prev, [selected.id]: e.target.value }))
                        }
                        placeholder={`${selected.name} 的说话风格`}
                        rows={2}
                        style={promptBox}
                      />
                    </label>
                  </>
                )}
              </SeatCard>
            )
          })}
        </div>
      </section>

      {!rulesReady ? (
        <CoachRulesGate
          gameLabel="拉密"
          steps={getRuleSteps('rummikub')}
          onConfirm={() => setRulesReady(true)}
        />
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 18 }}>
          <button type="button" style={btnPrimary} disabled={busy} onClick={requestStart}>
            {busy ? '准备中…' : '洗牌开局'}
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" style={btnSecondary} onClick={requestTutorial}>
              牌桌教学
            </button>
            <button
              type="button"
              style={{ ...btnSecondary, opacity: canContinue ? 1 : 0.45 }}
              onClick={() => void continueSave()}
              disabled={busy || !canContinue}
            >
              继续上局
            </button>
          </div>
          <p style={{ margin: 0, fontSize: 11, color: theme.inkMuted, lineHeight: 1.4 }}>
            首次开局会带牌桌教学（含合法组图例），随时可跳过。
          </p>
        </div>
      )}

      <p style={{ margin: '14px 0 0', fontSize: 11, color: theme.inkMuted, lineHeight: 1.45 }}>
        {personas.length > 0
          ? `宿主人设 ${personas.length} 位已接入；另有默认 NPC 可补位。`
          : localPersonas.length > 0
            ? `本机临时人设 ${localPersonas.length} 位；默认 NPC 也可选。`
            : '座位可随机默认 NPC；也可回大厅「人设」添加，或由宿主注入 personas。'}
      </p>
    </Shell>
  )
}

function Shell({ children }: { children: ReactNode }) {
  return <div style={shell}>{children}</div>
}

function TileDots() {
  return (
    <span style={{ display: 'inline-flex', gap: 3 }} aria-hidden>
      {[theme.tile.red, theme.tile.blue, theme.tile.yellow, theme.tile.black].map((c) => (
        <span
          key={c}
          style={{
            width: 8,
            height: 10,
            borderRadius: 2,
            background: c,
            boxShadow: '0 1px 0 rgba(0,0,0,0.15)',
          }}
        />
      ))}
    </span>
  )
}

function SeatCard(props: {
  index: number
  accent: string
  title: string
  meta: string
  right?: ReactNode
  children?: ReactNode
}) {
  const { index, accent, title, meta, right, children } = props
  return (
    <div style={seatCard}>
      <div style={{ display: 'flex', gap: 10, alignItems: 'flex-start' }}>
        <div
          style={{
            width: 36,
            height: 48,
            borderRadius: 6,
            background: theme.cream,
            border: `2px solid ${accent}`,
            color: accent,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontFamily: theme.fontDisplay,
            fontWeight: 700,
            fontSize: 16,
            flexShrink: 0,
          }}
        >
          {index}
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, alignItems: 'center' }}>
            <div style={{ fontWeight: 700, fontSize: 14, color: theme.ink }}>{title}</div>
            {right}
          </div>
          <div style={{ fontSize: 11, color: theme.inkMuted, marginTop: 2 }}>{meta}</div>
          {children}
        </div>
      </div>
    </div>
  )
}

function mergePersonas(host: Persona[]): Persona[] {
  const hostIds = new Set(host.map((p) => p.id))
  return [...host, ...DEFAULT_PERSONAS.filter((p) => !hostIds.has(p.id))]
}

const shell: CSSProperties = {
  height: '100%',
  minHeight: 480,
  padding: 18,
  boxSizing: 'border-box',
  fontFamily: theme.fontBody,
  color: theme.ink,
  position: 'relative',
  background: theme.felt,
  backgroundImage: `
    radial-gradient(ellipse at 20% 0%, rgba(255,255,255,0.08), transparent 45%),
    radial-gradient(ellipse at 80% 100%, rgba(0,0,0,0.18), transparent 50%),
    repeating-linear-gradient(
      0deg,
      transparent,
      transparent 11px,
      rgba(255,255,255,0.015) 11px,
      rgba(255,255,255,0.015) 12px
    )
  `,
  overflow: 'auto',
}

const title: CSSProperties = {
  margin: 0,
  fontFamily: theme.fontDisplay,
  fontSize: 34,
  fontWeight: 700,
  letterSpacing: '-0.03em',
  color: theme.cream,
  lineHeight: 1.1,
}

const subtitle: CSSProperties = {
  margin: '8px 0 0',
  fontSize: 13,
  color: 'rgba(244,239,230,0.72)',
}

const eyebrow: CSSProperties = {
  fontSize: 10,
  letterSpacing: '0.14em',
  color: 'rgba(244,239,230,0.55)',
  fontWeight: 600,
}

const panel: CSSProperties = {
  background: 'rgba(244,239,230,0.92)',
  borderRadius: 16,
  padding: 14,
  border: '1px solid rgba(255,255,255,0.35)',
}

const panelLabel: CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: '0.08em',
  color: theme.inkMuted,
  marginBottom: 10,
  textTransform: 'uppercase' as const,
}

const countChip: CSSProperties = {
  flex: 1,
  border: '1px solid',
  borderRadius: 12,
  padding: '10px 0',
  fontSize: 13,
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: theme.fontBody,
}

const seatCard: CSSProperties = {
  background: 'rgba(255,255,255,0.72)',
  borderRadius: 14,
  padding: 12,
  border: '1px solid rgba(26,24,20,0.06)',
}

const badgeYou: CSSProperties = {
  fontSize: 10,
  fontWeight: 700,
  letterSpacing: '0.08em',
  color: theme.tile.red,
  background: 'rgba(198,40,40,0.1)',
  padding: '3px 7px',
  borderRadius: 6,
}

const fieldLabel: CSSProperties = {
  display: 'block',
  fontSize: 11,
  fontWeight: 600,
  color: theme.inkMuted,
  marginTop: 10,
}

const select: CSSProperties = {
  display: 'block',
  width: '100%',
  marginTop: 6,
  boxSizing: 'border-box',
  borderRadius: 10,
  border: '1px solid rgba(26,24,20,0.12)',
  padding: '9px 10px',
  fontSize: 13,
  background: theme.cream,
  color: theme.ink,
  fontFamily: theme.fontBody,
}

const modeChip: CSSProperties = {
  flex: 1,
  border: '1px solid',
  borderRadius: 10,
  padding: '8px 0',
  fontSize: 12,
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: theme.fontBody,
}

const promptBox: CSSProperties = {
  display: 'block',
  width: '100%',
  marginTop: 6,
  boxSizing: 'border-box',
  borderRadius: 10,
  border: '1px solid rgba(26,24,20,0.12)',
  padding: 10,
  fontSize: 12,
  lineHeight: 1.45,
  fontFamily: theme.fontBody,
  background: theme.cream,
  color: theme.ink,
  resize: 'vertical',
}

const btnPrimary: CSSProperties = {
  border: 'none',
  background: theme.cream,
  color: theme.ink,
  borderRadius: 12,
  padding: '13px 16px',
  fontSize: 14,
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: theme.fontDisplay,
  letterSpacing: '0.02em',
}

const btnSecondary: CSSProperties = {
  flex: 1,
  border: '1px solid rgba(244,239,230,0.28)',
  background: 'rgba(0,0,0,0.18)',
  color: theme.cream,
  borderRadius: 12,
  padding: '11px 12px',
  fontSize: 13,
  fontWeight: 600,
  cursor: 'pointer',
  fontFamily: theme.fontBody,
}
