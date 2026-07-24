import { useState, type CSSProperties } from 'react'
import type { BanterMode, Persona, PersonaTone } from '../session/personas'
import { theme } from './theme'

export function PersonaPanel(props: {
  hostPersonas: Persona[]
  localPersonas: Persona[]
  onAddLocal: (p: Persona) => void
  onRemoveLocal: (id: string) => void
  onClose: () => void
}) {
  const { hostPersonas, localPersonas, onAddLocal, onRemoveLocal, onClose } = props
  const [name, setName] = useState('')
  const [prompt, setPrompt] = useState('')
  const [tone, setTone] = useState<PersonaTone>('tease')
  const [banterMode, setBanterMode] = useState<BanterMode>('auto')
  const [error, setError] = useState<string | null>(null)

  function submit() {
    const n = name.trim()
    if (!n) {
      setError('先写个名字')
      return
    }
    const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`
    onAddLocal({
      id,
      name: n,
      prompt: prompt.trim() || undefined,
      tone,
      banterMode,
      source: '本机添加',
    })
    setName('')
    setPrompt('')
    setError(null)
  }

  return (
    <div>
      <button type="button" style={back} onClick={onClose}>
        ← 返回大厅
      </button>
      <h2 style={h2}>人设</h2>
      <p style={hint}>
        自定义角色由宿主通过 <code>personas</code> 传入，不是游戏内置。这里可以先加临时人设试玩。
      </p>

      <section style={panel}>
        <div style={label}>宿主接入（只读）</div>
        {hostPersonas.length === 0 ? (
          <div style={empty}>尚未接入。示例：{'<GameShelf personas={[{ id, name, … }]} />'}</div>
        ) : (
          hostPersonas.map((p) => (
            <div key={p.id} style={row}>
              <div>
                <div style={{ fontWeight: 700 }}>{p.name}</div>
                <div style={meta}>
                  {p.source ?? 'host'} · {p.banterMode ?? 'auto'}
                  {p.prompt ? ` · ${p.prompt.slice(0, 24)}${p.prompt.length > 24 ? '…' : ''}` : ''}
                </div>
              </div>
              <span style={tag}>宿主</span>
            </div>
          ))
        )}
      </section>

      <section style={{ ...panel, marginTop: 12 }}>
        <div style={label}>本机临时人设</div>
        {localPersonas.length === 0 ? (
          <div style={empty}>还没有，下面可以新建。</div>
        ) : (
          localPersonas.map((p) => (
            <div key={p.id} style={row}>
              <div>
                <div style={{ fontWeight: 700 }}>{p.name}</div>
                <div style={meta}>{p.prompt ? p.prompt.slice(0, 36) : '无 prompt'}</div>
              </div>
              <button type="button" style={remove} onClick={() => onRemoveLocal(p.id)}>
                删除
              </button>
            </div>
          ))
        )}
      </section>

      <section style={{ ...panel, marginTop: 12 }}>
        <div style={label}>添加人设</div>
        <label style={field}>
          名字
          <input value={name} onChange={(e) => setName(e.target.value)} style={input} placeholder="例如：临时对手" />
        </label>
        <label style={field}>
          Prompt（说话风格）
          <textarea
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            style={textarea}
            rows={3}
            placeholder="例如：爱吐槽但其实很护短…"
          />
        </label>
        <label style={field}>
          语气
          <select value={tone} onChange={(e) => setTone(e.target.value as PersonaTone)} style={input}>
            <option value="tease">阴阳</option>
            <option value="gentle">温柔</option>
            <option value="chaos">疯批</option>
            <option value="deadpan">一本正经</option>
          </select>
        </label>
        <label style={field}>
          说话方式
          <select value={banterMode} onChange={(e) => setBanterMode(e.target.value as BanterMode)} style={input}>
            <option value="auto">自动吐槽</option>
            <option value="choose">自选台词（可闭嘴）</option>
            <option value="silent">不说只出牌</option>
          </select>
        </label>
        {error && <div style={{ color: theme.tile.red, fontSize: 12, marginTop: 8 }}>{error}</div>}
        <button type="button" style={primary} onClick={submit}>
          加人设
        </button>
      </section>

      <p style={{ marginTop: 14, fontSize: 11, color: 'rgba(244,239,230,0.55)', lineHeight: 1.45 }}>
        默认 NPC（隔壁桌、手气仙等）始终可在座位里选或随机；宿主人设优先显示。
      </p>
    </div>
  )
}

const back: CSSProperties = {
  border: '1px solid rgba(244,239,230,0.28)',
  background: 'rgba(0,0,0,0.18)',
  color: theme.cream,
  borderRadius: 10,
  padding: '8px 12px',
  fontSize: 12,
  cursor: 'pointer',
  fontFamily: theme.fontBody,
}
const h2: CSSProperties = {
  margin: '12px 0 6px',
  fontFamily: theme.fontDisplay,
  fontSize: 26,
  color: theme.cream,
}
const hint: CSSProperties = {
  margin: '0 0 14px',
  fontSize: 13,
  color: 'rgba(244,239,230,0.75)',
  lineHeight: 1.5,
}
const panel: CSSProperties = {
  background: 'rgba(244,239,230,0.92)',
  borderRadius: 16,
  padding: 14,
}
const label: CSSProperties = {
  fontSize: 11,
  fontWeight: 700,
  letterSpacing: '0.08em',
  color: theme.inkMuted,
  marginBottom: 10,
}
const empty: CSSProperties = { fontSize: 12, color: theme.inkMuted, lineHeight: 1.45 }
const row: CSSProperties = {
  display: 'flex',
  justifyContent: 'space-between',
  alignItems: 'center',
  gap: 8,
  padding: '8px 0',
  borderTop: '1px solid rgba(26,24,20,0.06)',
  color: theme.ink,
  fontSize: 13,
}
const meta: CSSProperties = { fontSize: 11, color: theme.inkMuted, marginTop: 2 }
const tag: CSSProperties = {
  fontSize: 10,
  fontWeight: 700,
  color: theme.tile.blue,
  background: 'rgba(21,101,192,0.12)',
  padding: '3px 7px',
  borderRadius: 6,
  flexShrink: 0,
}
const remove: CSSProperties = {
  border: '1px solid rgba(198,40,40,0.3)',
  background: 'transparent',
  color: theme.tile.red,
  borderRadius: 8,
  padding: '6px 8px',
  fontSize: 11,
  cursor: 'pointer',
}
const field: CSSProperties = {
  display: 'block',
  fontSize: 12,
  fontWeight: 600,
  color: theme.inkMuted,
  marginTop: 10,
}
const input: CSSProperties = {
  display: 'block',
  width: '100%',
  marginTop: 6,
  boxSizing: 'border-box',
  borderRadius: 10,
  border: '1px solid rgba(26,24,20,0.12)',
  padding: '9px 10px',
  fontSize: 13,
  fontFamily: theme.fontBody,
  background: theme.cream,
  color: theme.ink,
}
const textarea: CSSProperties = { ...input, resize: 'vertical' as const, lineHeight: 1.45 }
const primary: CSSProperties = {
  marginTop: 14,
  width: '100%',
  border: 'none',
  background: theme.feltDeep,
  color: theme.cream,
  borderRadius: 12,
  padding: '12px 14px',
  fontSize: 13,
  fontWeight: 700,
  cursor: 'pointer',
  fontFamily: theme.fontDisplay,
}
