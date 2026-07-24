# Phone Board Games MCP（Cursor）

可嵌入包 `@star/phone-games` 的 **Cursor / Claude Desktop** stdio MCP：用 `board_*` 工具在本机开桌面对局。

对局状态写在本机目录（默认 `~/.phone-games-mcp`），**不驱动**宿主 UI。

## 工具一览

| 工具 | 作用 |
|------|------|
| `board_list_games` | 列出游戏 |
| `board_open` | 仅返回「去宿主大厅」指引 |
| `board_invite` | 写 `pending-invite.json` 供宿主可选读取 |
| `board_get_points` | 本机积分快照 |
| `board_start_match` | 开局并落盘 |
| `board_get_state` / `board_list_legal` | 状态 / 合法动作 |
| `board_apply_action` / `board_play_turn` | 出牌 / companion AI 一手 |
| `board_banter` | 塞嘴炮 |
| `board_clear_match` | 清对局 |

## 配置示例

本仓库示例见 `cursor-mcp.example.json`。把路径改成你本机 clone 目录后，写入 `%USERPROFILE%\.cursor\mcp.json`，重启 Cursor / 重载 MCP，工具列表应出现 `phone-board-games`。

```json
{
  "mcpServers": {
    "phone-board-games": {
      "command": "npx",
      "args": ["tsx", "/absolute/path/to/packages/phone-games/mcp/server.ts"],
      "cwd": "/absolute/path/to/packages/phone-games",
      "env": {
        "PHONE_GAMES_MCP_DIR": "/absolute/path/to/.phone-games-mcp"
      }
    }
  }
}
```

宿主若提供 bridge API，可读取同目录下的 `pending-invite.json`（Cursor 调 `board_invite` 后）。

## 环境变量

- `PHONE_GAMES_MCP_DIR` — 数据目录（match / localStorage / invite）

## 与宿主关系

| | Cursor MCP | 宿主内 `board_*`（若有） |
|--|------------|-------------------------|
| 进程 | 本机 stdio MCP | 宿主 App |
| 状态 | `~/.phone-games-mcp` | 浏览器 / 宿主存储 |

默认 companion 人设是通用牌友占位；产品角色请由宿主通过 `personas` 注入，**不要**写进本开源包。
