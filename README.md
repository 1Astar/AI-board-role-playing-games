# AI Board Role-Playing Games (`phone-games`)

可嵌入宿主 App 的卡牌 / 桌游小游戏包。通用开源：内置 NPC + 宿主注入人设，**不绑定任何特定产品角色**。

仓库：https://github.com/1Astar/AI-board-role-playing-games  
许可：[MIT](./LICENSE) · 宿主接入：[docs/HOSTING.md](./docs/HOSTING.md) · 变更：[CHANGELOG.md](./CHANGELOG.md)

当前版本：**0.2.0**

## 游戏

- **大厅**：选游戏 / 管理人设 / **游戏库**（CEDAR 外链）
- **拉密** · **UNO** · **小丑牌** · **爆炸猫咪** · **璀璨宝石**
- **清版大富翁** · **涩涩大富翁（18+）** · **Flip 7** · **奥地利大饭店**
- **萝萝牌** · **卡卡颂** · **骰子街** · **七大奇迹：对决** · **勃艮第城堡**
- **底特律变人 · AI**（精简章；外链署名上游）
- **出牌流水**：牌桌底部展示各方公开出牌（不偷看手牌）

## 人设怎么加

包内只带通用 NPC。自定义角色由宿主通过 `personas` 注入：

```tsx
<GameShelf
  personas={[
    { id: 'alice', name: 'Alice', source: 'host', tone: 'tease', prompt: '…', banterMode: 'choose' },
    { id: 'bob', name: 'Bob', source: 'host', tone: 'gentle', prompt: '…' },
  ]}
/>
```

独立 demo：大厅点 **人设 → 添加人设** 可建临时角色试玩。更多字段与回调见 [docs/HOSTING.md](./docs/HOSTING.md)。

大厅 **游戏库** 进入 CEDAR 外链列表（[toy.cedarstar.org](https://toy.cedarstar.org/)），不内嵌对方代码。

## 积分（大输赢）

- 所有游戏共用一个总积分（大厅右上角）
- 完成牌桌教学：一次性 +3
- 终局按**名次加减**；大胜加倍 / 垫底倒扣
- 人类分可为负；AI 进「人设口袋」。负分时可向人设讨要转移

## 版本与发版

| 位 | 含义 |
|----|------|
| 大版本 | 产品方向变（仪式 / 解读结构 / 定位） |
| 小版本 | 新模块 / 新能力 |
| 修订号 | 修 bug、打磨、文案；0.2.x 多数功能也按修订发 |

| 分支 | 用途 |
|------|------|
| `main` | 稳定可演示，打 tag、部署 |
| `develop` | 日常开发；发版后从 `main` 合回 |

流程：改版本号 → 写 `CHANGELOG.md` → `commit`（`release: vX.Y.Z …`）→ `push main --tags` → `develop` merge `main` 再 push。

## 开发

```bash
npm install
npm test
npm run dev
```

Demo 默认：http://localhost:5179

Cursor MCP 见 [`packages/phone-games/mcp/README.md`](./packages/phone-games/mcp/README.md)。
