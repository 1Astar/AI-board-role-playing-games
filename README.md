# phone-games

可嵌入宿主 App 的卡牌小游戏包（拉密 / UNO）。

## 游戏

- **大厅**：先选游戏 / 管理人设
- **拉密**：2～4 人，规则 AI + 人设嘴炮 + 牌桌教学
- **UNO**：2～4 人，禁/转/+2/万能/+4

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

独立 demo：大厅点 **人设 → 添加人设** 可建临时角色试玩。

## 积分

- 所有游戏共用一个总积分（大厅右上角可见）
- 完成牌桌教学：一次性 +3
- 结算建议（已实现）：**胜 +3 / 负 +1（参与分）**

```bash
cd 产品/c小游戏
npm install
npm test
npm run dev
```

Demo：http://localhost:5179
