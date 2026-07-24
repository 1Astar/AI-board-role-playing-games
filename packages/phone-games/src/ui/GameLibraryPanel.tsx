import type { CSSProperties } from 'react'
import {
  CEDAR_BIND_STEPS,
  CEDAR_FEATURED,
  CEDAR_HUB_URL,
  openExternalUrl,
  type CedarLink,
} from './cedarLinks'
import { theme } from './theme'

/** Extra catalog rows shown only inside 游戏库（仍全部外链）. */
const MORE_LINKS: CedarLink[] = [
  {
    id: 'ciyuwu',
    name: '词与物',
    blurb: '暗黑文字 Roguelike',
    url: 'https://github.com/yuyixuanfu/ci-yu-wu',
    source: '@yuyixuanfu',
  },
  {
    id: 'arcade',
    name: '街机厅',
    blurb: '文字街机 · 筹码',
    url: 'https://github.com/reneyuxi0402/claude-arcade',
    source: '@reneyuxi0402',
  },
  {
    id: 'garden_cat',
    name: '花园与猫咪',
    blurb: '长期养成',
    url: 'https://github.com/racy1501/Garden-Cat-Engine',
    source: '@racy1501',
  },
  {
    id: 'travel',
    name: '旅行',
    blurb: '明信片 · 纪念品',
    url: 'https://github.com/shenchesilas-stack/travel-mcp',
    source: '@shenchesilas-stack',
  },
]

export function GameLibraryPanel(props: { onClose: () => void }) {
  const { onClose } = props
  const all = [...CEDAR_FEATURED, ...MORE_LINKS]
  return (
    <div>
      <button type="button" style={backBtn} onClick={onClose}>
        ← 游戏大厅
      </button>
      <h2 style={h2}>游戏库</h2>
      <p style={hint}>
        CEDAR 合集外链快捷入口。作品在对方站点 / GitHub，本包只做跳转。
      </p>

      <button type="button" style={hubCard} onClick={() => openExternalUrl(CEDAR_HUB_URL)}>
        <div style={{ textAlign: 'left', flex: 1 }}>
          <div style={{ fontFamily: theme.fontDisplay, fontWeight: 700, fontSize: 17 }}>CEDAR TOY 门户</div>
          <div style={{ fontSize: 12, color: theme.inkMuted, marginTop: 4 }}>toy.cedarstar.org · 完整目录</div>
        </div>
        <span style={{ fontWeight: 700, color: theme.feltDeep }}>打开 ↗</span>
      </button>

      <aside style={bindTip} aria-label="CEDAR 人机绑定">
        <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 6 }}>人机绑定（码由「小机」MCP 签发）</div>
        <ol style={{ margin: 0, paddingLeft: 18, fontSize: 12, lineHeight: 1.5, color: theme.inkMuted }}>
          {CEDAR_BIND_STEPS.map((step, i) => (
            <li key={i} style={{ marginBottom: 4 }}>
              {step}
            </li>
          ))}
        </ol>
        <div style={{ marginTop: 6, fontSize: 11, color: theme.inkMuted }}>
          详解：机侧 MCP · get_guide(game=&quot;account&quot;)
        </div>
      </aside>

      <div style={{ marginTop: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
        {all.map((item) => (
          <button
            key={item.id}
            type="button"
            style={row}
            onClick={() => openExternalUrl(item.url)}
            title={item.url}
          >
            <div style={{ textAlign: 'left', flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 14, color: theme.ink }}>{item.name}</div>
              <div style={{ fontSize: 12, color: theme.inkMuted, marginTop: 2 }}>
                {item.blurb}
                {item.source ? ` · ${item.source}` : ''}
              </div>
            </div>
            <span style={{ fontSize: 12, color: theme.feltDeep, fontWeight: 700, flexShrink: 0 }}>外链 ↗</span>
          </button>
        ))}
      </div>
    </div>
  )
}

const h2: CSSProperties = {
  margin: '10px 0 6px',
  fontFamily: theme.fontDisplay,
  fontSize: 28,
  color: theme.cream,
}

const hint: CSSProperties = { margin: '0 0 14px', fontSize: 13, color: 'rgba(244,239,230,0.7)', lineHeight: 1.45 }

const backBtn: CSSProperties = {
  border: '1px solid rgba(244,239,230,0.28)',
  background: 'rgba(0,0,0,0.18)',
  color: theme.cream,
  borderRadius: 10,
  padding: '8px 12px',
  fontSize: 12,
  cursor: 'pointer',
  fontFamily: theme.fontBody,
}

const hubCard: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 12,
  width: '100%',
  boxSizing: 'border-box',
  background: theme.cream,
  borderRadius: 16,
  padding: 14,
  border: `2px solid ${theme.tile.yellow}`,
  cursor: 'pointer',
  fontFamily: theme.fontBody,
  color: theme.ink,
}

const bindTip: CSSProperties = {
  marginTop: 12,
  padding: '12px 14px',
  borderRadius: 14,
  background: 'rgba(0,0,0,0.22)',
  border: '1px solid rgba(244,239,230,0.16)',
  color: theme.cream,
  fontFamily: theme.fontBody,
  textAlign: 'left',
}

const row: CSSProperties = {
  display: 'flex',
  alignItems: 'center',
  gap: 10,
  width: '100%',
  boxSizing: 'border-box',
  background: 'rgba(244,239,230,0.92)',
  borderRadius: 14,
  padding: '12px 14px',
  border: '1px solid rgba(26,24,20,0.08)',
  cursor: 'pointer',
  fontFamily: theme.fontBody,
  textAlign: 'left',
}
