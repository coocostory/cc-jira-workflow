const express = require('express');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const db = require('./db');
const config = require('./config');

// 动态导入 ES modules agents
let qaAgent, devAgent;
async function loadAgents() {
  qaAgent = await import('./agents/qa.mjs');
  devAgent = await import('./agents/dev.mjs');
}
loadAgents().catch(console.error);

const app = express();
app.use(cors());
app.use(express.json());

// 创建 Agent 工作目录
const AGENTS_DIR = path.join(__dirname, 'agents');
fs.mkdirSync(path.join(AGENTS_DIR, 'qa', 'work'), { recursive: true });
fs.mkdirSync(path.join(AGENTS_DIR, 'dev', 'work'), { recursive: true });

// === API 路由 ===

// 获取所有 Issue
app.get('/api/issues', async (req, res) => {
  const issues = await db.getAllIssues();
  res.json(issues);
});

// 获取 Issue 详情（含聊天记录）
app.get('/api/issues/:id', async (req, res) => {
  const { id } = req.params;
  const issue = await db.getIssue(id);
  if (!issue) {
    return res.status(404).json({ error: 'Issue not found' });
  }
  const messages = await db.getMessages(id);
  res.json({ ...issue, messages });
});

// 新增 Issue（老板输入 Key）
app.post('/api/issues', async (req, res) => {
  const { keys } = req.body; // 支持多个 Key: ["TOS-101", "TOS-102"]

  if (!Array.isArray(keys) || keys.length === 0) {
    return res.status(400).json({ error: 'keys is required' });
  }

  const results = [];

  for (const key of keys) {
    try {
      // 调用模拟 JIRA API 获取 Issue 信息
      const axios = require('axios');
      const response = await axios.get(`http://localhost:3001/api/issue/${key}`, {
        responseType: 'text'
      });

      const issueText = response.data;
      const issueId = await db.createIssue(key, issueText, 'Open', 'dev');

      // 自动触发 Dev Agent 分析
      devAgent.analyzeIssue(issueId, key, issueText);

      results.push({ key, success: true, issueId });
    } catch (error) {
      results.push({ key, success: false, error: error.message });
    }
  }

  res.json({ results });
});

// 更新 Issue 状态（老板手动 Closed）
app.patch('/api/issues/:id', async (req, res) => {
  const { id } = req.params;
  const { status } = req.body;

  if (status === 'Closed') {
    const updated = await db.updateIssueStatus(id, 'Closed');
    if (updated) {
      return res.json({ success: true });
    }
  }

  res.status(400).json({ error: 'Invalid operation' });
});

// Agent 添加消息
app.post('/api/issues/:id/messages', async (req, res) => {
  const { id } = req.params;
  const { sender, content, type } = req.body;

  const message = await db.addMessage(id, sender, content, type);

  // 如果是 Dev 的分析结论，触发 QA 审批
  if (sender === 'dev' && type === 'analysis') {
    qaAgent.reviewIssue(id, content);
  }

  res.json(message);
});

// 获取升级给老板的 Issue
app.get('/api/issues/:id/escalated', async (req, res) => {
  const { id } = req.params;
  const issue = await db.getIssue(id);
  const escalated = (await db.getEscalationCount(id)) >= 2;

  res.json({ escalated });
});

// 重新分析 Issue
app.post('/api/issues/:id/reanalyze', async (req, res) => {
  const { id } = req.params;

  try {
    const issue = await db.getIssue(id);
    if (!issue) {
      return res.status(404).json({ error: 'Issue not found' });
    }

    // 增加分析轮次
    await db.incrementAnalysisRound(id);
    const newRound = await db.getAnalysisRound(id);

    // 添加分界线消息
    await db.addMessage(id, 'system', `━━━ 第 ${newRound} 轮分析开始 ━━━`, 'divider', newRound);

    // 触发 Dev Agent 重新分析
    devAgent.analyzeIssue(id, issue.key, issue.description);

    res.json({ success: true, round: newRound });
  } catch (error) {
    console.error('Reanalyze error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 获取 Agent 日志
app.get('/api/issues/:id/agent-logs/:agentType', async (req, res) => {
  const { id, agentType } = req.params;

  try {
    if (!['dev', 'qa'].includes(agentType)) {
      return res.status(400).json({ error: 'Invalid agent type' });
    }

    const logs = await db.getAgentLogs(id, agentType);

    // 格式化为前端需要的结构
    const formattedLogs = {
      agentType,
      turns: logs.map(log => ({
        round: log.round,
        ...log.log_data,
        createdAt: log.created_at
      }))
    };

    res.json(formattedLogs);
  } catch (error) {
    console.error('Get agent logs error:', error);
    res.status(500).json({ error: error.message });
  }
});

// 健康检查
app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

const PORT = config.ports.backend;
app.listen(PORT, () => {
  console.log(`CC Server running on http://localhost:${PORT}`);
  console.log(`Agents ready: qa, dev`);
  console.log(`Model: ${config.model.dev.model}`);
});
