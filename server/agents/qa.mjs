/**
 * QA Agent - 使用 LangChain createAgent API
 * 基于 langchain_agent_demo.js 的实现方式
 */

import { createAgent, tool } from "langchain";
import { ChatOpenAI } from "@langchain/openai";
import { z } from "zod";
import path from "path";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 动态导入 CommonJS 模块
const db = await import("../db.js").then(m => m.default || m);
const config = await import("../config.js").then(m => m.default || m);

// ==================== Agent 日志记录 ====================
const agentLogs = new Map();

function startLogSession(issueId) {
  const sessionId = `qa-${issueId}-${Date.now()}`;
  agentLogs.set(sessionId, {
    issueId,
    turns: [],
    startTime: Date.now()
  });
  return sessionId;
}

function addLogEntry(sessionId, entry) {
  const session = agentLogs.get(sessionId);
  if (session) {
    session.turns.push({
      ...entry,
      timestamp: Date.now()
    });
  }
}

async function saveLogSession(sessionId, round) {
  const session = agentLogs.get(sessionId);
  if (session) {
    try {
      await db.saveAgentLog(session.issueId, "qa", round, {
        turns: session.turns,
        startTime: session.startTime,
        endTime: Date.now()
      });
      agentLogs.delete(sessionId);
    } catch (error) {
      console.error("[QA Agent] 保存日志失败:", error);
    }
  }
}

// ==================== 模型配置 ====================
const modelConfig = config.model.qa;
const model = new ChatOpenAI({
  model: modelConfig.model,
  apiKey: modelConfig.apiKey,
  configuration: { baseURL: modelConfig.baseURL },
  temperature: modelConfig.temperature
});

// ==================== 工具定义 ====================

const getIssueDetails = tool(
  async ({ issueId }) => {
    const issue = await db.getIssue(issueId);
    if (!issue) return `Issue ${issueId} 不存在`;
    return `【Key】${issue.key}\n【状态】${issue.status}\n【描述】\n${issue.description}`;
  },
  {
    name: "get_issue_details",
    description: "获取 Issue 详情",
    schema: z.object({
      issueId: z.number().describe("Issue ID")
    })
  }
);

const getMessages = tool(
  async ({ issueId, sender }) => {
    const messages = await db.getMessages(issueId);
    let filtered = sender ? messages.filter(m => m.sender === sender) : messages;
    if (filtered.length === 0) return "无消息";
    return filtered.map(m => `[${m.sender.toUpperCase()}] ${m.content}`).join("\n\n---\n\n");
  },
  {
    name: "get_messages",
    description: "获取消息记录",
    schema: z.object({
      issueId: z.number().describe("Issue ID"),
      sender: z.enum(["dev", "qa"]).optional().describe("发送者筛选")
    })
  }
);

const getEscalationCount = tool(
  async ({ issueId }) => {
    const count = await db.getEscalationCount(issueId);
    return `升级次数: ${count}`;
  },
  {
    name: "get_escalation_count",
    description: "获取 Issue 的升级次数",
    schema: z.object({
      issueId: z.number().describe("Issue ID")
    })
  }
);

const getDevAnalysis = tool(
  async ({ issueId }) => {
    const messages = await db.getMessages(issueId);
    const analyses = messages.filter(m => m.sender === "dev" && m.type === "analysis");
    if (analyses.length === 0) return "Dev 未提交分析";
    return `Dev 分析:\n${analyses[analyses.length - 1].content}`;
  },
  {
    name: "get_dev_analysis",
    description: "获取 Dev 的分析结果",
    schema: z.object({
      issueId: z.number().describe("Issue ID")
    })
  }
);

const tools = [getIssueDetails, getMessages, getEscalationCount, getDevAnalysis];

// ==================== 创建 Agent ====================

const qaAgent = createAgent({
  model,
  tools,
  systemPrompt: `你是一名测试工程师，审批研发的问题分析。

【判断标准】
- Fix: 检查根因是否明确，证据是否充分
- WF: 检查是否有设计文档支持
- Cannot Reproduce: 检查是否需要更多信息
- 升级>=2次 → 升级给老板

【回复格式】
【决定】同意 / 拒绝
【理由】...`
});

// ==================== 辅助函数 ====================

function parseReview(text) {
  const decisionMatch = text.match(/【决定】([^\n]+)/);
  const reasonMatch = text.match(/【理由】([\s\S]+)/);
  const decision = decisionMatch ? decisionMatch[1].trim() : "";
  const approved = decision.includes("同意") || decision.toLowerCase().includes("approve");
  return { approved, reason: reasonMatch ? reasonMatch[1].trim() : text };
}

// ==================== Agent 执行 ====================

async function runQaAgent(issueId, devAnalysis, escalationCount, previousRejections, logSessionId = null) {
  const userMessage = `审批研发分析。

【Issue ID】${issueId}
【升级次数】${escalationCount}
${previousRejections ? `【之前拒绝理由】\n${previousRejections}\n` : ""}
【研发分析】
${devAnalysis}

使用工具查看详情后给出决定。`;

  // 记录输入
  if (logSessionId) {
    addLogEntry(logSessionId, {
      type: "input",
      label: "用户输入",
      value: userMessage,
      children: []
    });
  }

  // 使用 createAgent 的流式 API
  const stream = await qaAgent.stream(
    { messages: [{ role: "user", content: userMessage }] },
    { streamMode: "values" }
  );

  let finalContent = "";

  for await (const chunk of stream) {
    const latestMessage = chunk.messages[chunk.messages.length - 1];

    if (latestMessage?.tool_calls) {
      // 记录工具调用
      if (logSessionId) {
        for (const tc of latestMessage.tool_calls) {
          addLogEntry(logSessionId, {
            type: "tool_call",
            label: `调用工具: ${tc.name}`,
            value: JSON.stringify(tc.args, null, 2),
            children: []
          });
        }
      }
      console.log(`[QA Agent] 调用工具: ${latestMessage.tool_calls.map(tc => tc.name).join(", ")}`);
    }

    if (latestMessage?.content && !latestMessage?.tool_calls) {
      finalContent = latestMessage.content;
    }
  }

  // 记录最终输出
  if (logSessionId) {
    addLogEntry(logSessionId, {
      type: "output",
      label: "最终输出",
      value: finalContent
    });
  }

  return finalContent;
}

async function reviewIssue(issueId, devAnalysis) {
  console.log(`[QA Agent] Reviewing issue ${issueId}...`);

  try {
    const escalationCount = await db.getEscalationCount(issueId);
    const round = await db.getAnalysisRound(issueId);

    if (escalationCount >= config.agent.escalationThreshold) {
      await db.addMessage(issueId, "qa", "已多次沟通未达成一致，升级给老板处理。", "escalated");
      await db.updateIssueStatus(issueId, "Escalated");
      console.log(`[QA Agent] Issue ${issueId} escalated`);
      return;
    }

    const messages = await db.getMessages(issueId);
    const previousRejections = messages
      .filter(m => m.sender === "qa" && m.type === "rejection")
      .map(m => m.content)
      .join("\n\n");

    // 启动日志会话
    const logSessionId = startLogSession(issueId);

    const review = await runQaAgent(issueId, devAnalysis, escalationCount, previousRejections, logSessionId);
    console.log(`[QA Agent] Review completed for issue ${issueId}`);

    const { approved, reason } = parseReview(review);

    if (approved) {
      await db.updateIssueStatus(issueId, "Resolved");
      await db.addMessage(issueId, "qa", `审批通过。${reason}`, "approval");
      console.log(`[QA Agent] Issue ${issueId} approved`);
    } else {
      await db.incrementEscalation(issueId);
      const newCount = await db.getEscalationCount(issueId);

      if (newCount >= config.agent.escalationThreshold) {
        await db.addMessage(issueId, "qa", `审批拒绝（第${newCount}次）。${reason}\n\n已升级给老板。`, "escalated");
        await db.updateIssueStatus(issueId, "Escalated");
        console.log(`[QA Agent] Issue ${issueId} escalated`);
      } else {
        await db.addMessage(issueId, "qa", `审批拒绝（第${newCount}次）。${reason}`, "rejection");
        console.log(`[QA Agent] Issue ${issueId} rejected`);
      }
    }

    // 保存日志到数据库
    await saveLogSession(logSessionId, round);

    // 如果不是升级状态，触发 Dev Agent 重新分析
    if (!approved && escalationCount + 1 < config.agent.escalationThreshold) {
      const devAgent = await import("./dev.mjs");
      await devAgent.reanalyzeIssue(issueId, reason);
    }

  } catch (error) {
    console.error(`[QA Agent] Error:`, error);
    await db.addMessage(issueId, "qa", `审批出错: ${error.message}`, "error");
  }
}

export { reviewIssue };
