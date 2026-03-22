# CC - Jira 工作流模拟系统

一个模拟软件公司测试发现问题、研发解决问题的 AI Agent 工作流系统。

## 系统架构

```
┌─────────────────────────────────────────────────────────────────┐
│                         老板（你）                               │
│                    浏览器访问 Web UI                            │
└───────────────────────────┬─────────────────────────────────────┘
                            │
                    ┌───────▼────────┐
                    │  React 前端    │ (端口 5173)
                    │  Issue 列表     │
                    └───────┬────────┘
                            │
                    ┌───────▼────────┐
                    │  后端服务      │ (端口 3000)
                    │  - 路由调度    │
                    │  - SQLite DB   │
                    │  - Agent 管理  │
                    └───────┬────────┘
                            │
            ┌───────────────┼───────────────┐
            │               │               │
    ┌───────▼───────┐ ┌────▼─────┐ ┌─────▼──────┐
    │ Dev Agent     │ │ QA Agent │ │ Mock APIs  │
    │ - 分析问题    │ │ - 审批   │ │ - JIRA API │
    │ - 下载日志    │ │ - 升级   │ │ - File Srv │
    │ - 给出结论    │ │          │ │            │
    └───────────────┘ └──────────┘ └────────────┘
            │               │               │
            └───────────────┴───────────────┘
                    │
            ┌───────▼────────┐
            │  Omlx API      │ (localhost:8000)
            │  Qwen3.5 模型   │
            └────────────────┘
```

## 技术栈

- **前端**: React + Vite + TailwindCSS + Lucide Icons
- **后端**: Express + SQLite
- **AI Agent**: LangChain (createAgent API) + OpenAI 兼容 API
- **模型**: Qwen3.5 (通过 omlx 本地运行)

## 工作流程

```
老板输入 Issue Key
        │
        ▼
  从 Mock JIRA API 获取问题
        │
        ▼
  分配给 Dev Agent
        │
        ▼
  Dev Agent 分析:
  - 下载日志（支持 zip）
  - 调用 AI 分析
  - 给出结论: Fix/WF/Can't Reproduce
        │
        ▼
  分配给 QA Agent
        │
        ▼
  QA Agent 审批
        │
    ┌───┴───┐
    │       │
  同意    不同意
    │       │
    ▼       ▼
Resolved  重新分析
    │       │
    │   ┌───┴────┐
    │   │ 不足2次 │  ≥2次
    │   ▼         ▼
    │ Dev重新   升级老板
    │   │         │
    └───┴─────────┘
        │
    老板手动 Closed
```

## 快速开始

### 1. 安装依赖

```bash
cd ~/Developer/cc
npm install
cd web && npm install
```

### 2. 确保 Omlx 服务运行

```bash
# 启动 omlx 服务 (或使用 ollama)
omlx serve

# 确保服务在 localhost:8000 运行
curl http://localhost:8000/v1/models
```

### 3. 启动后端服务

```bash
cd ~/Developer/cc
./start.sh
```

### 4. 启动前端（新终端）

```bash
cd ~/Developer/cc/web
npm run dev
```

### 5. 访问系统

打开浏览器访问: `http://localhost:5173`

### 6. 测试

可用的测试 Issue Key:
- `TOS-101` - 登录后首页加载失败（简单日志）
- `TOS-102` - 支付回调处理异常（压缩包日志）
- `TOS-103` - 搜索功能不稳定（信息不足）
- `TOS-104` - 导出报表内存溢出
- `TOS-105` - 定时任务未执行

## 停止服务

```bash
cd ~/Developer/cc
./stop.sh
```

## 目录结构

```
cc/
├── api/                   # 模拟 JIRA API (端口 3001)
│   └── index.js
├── file-server/           # 文件服务器 (端口 3002)
│   └── index.js
├── server/                # 主后端服务 (端口 3000)
│   ├── index.js           # Express 服务
│   ├── db.js              # SQLite 数据层
│   ├── config.js          # 配置文件
│   └── agents/
│       ├── dev.mjs        # 研发 Agent (ES Modules)
│       ├── qa.mjs         # 测试 Agent (ES Modules)
│       ├── dev/work/      # Dev 工作目录
│       └── qa/work/       # QA 工作目录
├── web/                   # React 前端 (Vite)
│   └── src/
│       └── App.jsx
├── logs/                  # 测试日志文件
├── langchain_agent_demo.js # LangChain Agent 示例
├── db.sqlite              # SQLite 数据库
├── start.sh               # 启动脚本
└── stop.sh                # 停止脚本
```

## Agent 实现

Dev 和 QA Agent 使用 LangChain 的 `createAgent` API：

```javascript
import { createAgent, tool } from "langchain";
import { ChatOpenAI } from "@langchain/openai";
import { z } from "zod";

// 定义工具
const myTool = tool(
  async ({ param }) => {
    // 工具逻辑
    return "结果";
  },
  {
    name: "my_tool",
    description: "工具描述",
    schema: z.object({
      param: z.string().describe("参数描述")
    })
  }
);

// 创建 Agent
const agent = createAgent({
  model,
  tools: [myTool],
  systemPrompt: "你是一个助手..."
});

// 流式调用
const stream = await agent.stream(
  { messages: [{ role: "user", content: "问题" }] },
  { streamMode: "values" }
);

for await (const chunk of stream) {
  // 处理响应
}
```

## 配置

在 `server/config.js` 中配置模型和服务：

```javascript
module.exports = {
  ports: {
    backend: 3000,
    mockApi: 3001,
    fileServer: 3002,
  },
  model: {
    dev: {
      model: 'Qwen3.5-2B-6bit',
      apiKey: 'not-needed',
      baseURL: 'http://localhost:8000/v1',
      temperature: 0.2,
    },
    qa: {
      model: 'Qwen3.5-2B-6bit',
      apiKey: 'not-needed',
      baseURL: 'http://localhost:8000/v1',
      temperature: 0.1,
    },
  },
  agent: {
    escalationThreshold: 2,  // 升级阈值
    devMaxTurns: 10,         // Dev Agent 最大轮次
  },
};
```

## 数据库 Schema

```sql
-- Issues 表
CREATE TABLE issues (
  id INTEGER PRIMARY KEY,
  key TEXT UNIQUE,
  description TEXT,
  status TEXT,           -- Open/Resolved/Closed/Escalated
  assignee TEXT,         -- dev/qa
  analysis_round INTEGER, -- 分析轮次
  created_at DATETIME,
  updated_at DATETIME
);

-- Messages 表（聊天记录）
CREATE TABLE messages (
  id INTEGER PRIMARY KEY,
  issue_id INTEGER,
  sender TEXT,           -- dev/qa/system
  content TEXT,
  type TEXT,             -- status/analysis/approval/rejection/escalated/divider
  round INTEGER,         -- 所属轮次
  created_at DATETIME
);

-- Escalations 表（升级计数）
CREATE TABLE escalations (
  id INTEGER PRIMARY KEY,
  issue_id INTEGER,
  count INTEGER
);

-- Agent Logs 表（Agent 执行日志）
CREATE TABLE agent_logs (
  id INTEGER PRIMARY KEY,
  issue_id INTEGER,
  agent_type TEXT,       -- dev/qa
  round INTEGER,
  log_data TEXT,         -- JSON 格式的日志
  created_at DATETIME
);
```

## 前端功能

- **Issue 列表**: 显示所有 Issue 及其状态
- **Issue 详情**: 查看问题描述、分析过程、讨论记录
- **Agent 日志**: 点击头像可查看 Agent 执行的详细日志
- **多轮分析**: 支持重新分析，显示分析轮次
- **状态流转**: Open → Resolved → Closed / Escalated

## License

MIT
