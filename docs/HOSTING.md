# 宿主接入指南

`@star/phone-games` 是可嵌入的卡牌对局包（拉密 / UNO）。包内只带通用 NPC；**业务角色由宿主注入**，不要把特定产品人设写进本仓库。

## 安装

在 monorepo / 宿主 App 中：

```bash
# 本仓库 workspace
npm install
```

或把 `packages/phone-games` 链到宿主依赖后：

```ts
import { GameShelf } from '@star/phone-games'
```

Peer：`react` / `react-dom` ^18 或 ^19。

## 最小接入

```tsx
import { GameShelf } from '@star/phone-games'

export function GamesScreen() {
  return (
    <div style={{ height: '100%', maxWidth: 420, margin: '0 auto' }}>
      <GameShelf
        personas={[
          {
            id: 'alice',
            name: 'Alice',
            source: 'host',
            tone: 'tease',
            prompt: '爱损人但会补刀安慰。',
            banterMode: 'choose', // auto | choose | silent
          },
        ]}
        humanSeat={{ displayName: '你', personaId: 'alice' }}
        defaultSeatCount={2}
      />
    </div>
  )
}
```

大厅可进 **人设** 面板添加本机临时角色（仅本地试玩，不会写回宿主）。

## 人设字段

| 字段 | 说明 |
|------|------|
| `id` / `name` | 稳定 ID + 展示名 |
| `tone` | `tease` / `gentle` / `chaos` / `deadpan`，影响默认嘴炮池 |
| `prompt` | 宿主人设摘要；嘴炮会夹一句短提示 |
| `banterMode` | `auto` 自动说 / `choose` 出牌后选手动台词 / `silent` 只出牌 |
| `banter` | 可选自定义 `(event) => string \| null` |
| `source` | 建议标 `host`，便于区分包内 NPC |

## 存档与积分

- **拉密存档**：默认 `createLocalSaveStore()`；可注入 `saveStore` / `slotId`。
- **积分**：所有游戏共用 `localStorage` 键 `phone-games:points:v1`。
  - 名次加减：约 `+6 / +2 / -1 / -3`（两人局败者按 −1）
  - 大胜加倍：亚军剩牌 ≥ 5 时，冠军分 ×2
  - 垫底倒扣：末名剩牌 ≥ 8 时再 −2
  - 人类分可负；AI 分进人设口袋，负分时可在大厅 **向人设讨要** 转移
- 也可用纯函数：`settleMatchPoints` / `begFromPersona` / `getPoints`。

## 可选回调

```tsx
<GameShelf
  personas={...}
  onBanter={(seatId, text, persona) => {
    // 同步到宿主聊天气泡等
  }}
  onChooseBanter={async ({ persona, candidates }) => {
    // 返回选中的一句，或 null = 沉默
    return candidates[0] ?? null
  }}
  onLocalPersonasChange={(list) => {
    // 可选：把本机临时人设同步到宿主
  }}
/>
```

## 只嵌单游戏

```tsx
import { UnoApp, RummikubTable, startSession } from '@star/phone-games'
```

一般更推荐直接用 `GameShelf`（大厅 + 两游戏 + 人设 + 结算 UI）。

## 开源约定

- License：见仓库根目录 `LICENSE`（MIT）
- 不要把宿主私有角色、密钥、产品文案提交进本包
- Demo：`npm run dev` → http://localhost:5179

## Cursor MCP（board_*）

桌游工具也可作为 **真 MCP** 给 Cursor 用（与宿主内同名 `board_*` 工具状态独立）：

见 [`packages/phone-games/mcp/README.md`](../packages/phone-games/mcp/README.md)。

```bash
cd packages/phone-games
npm run mcp
```
