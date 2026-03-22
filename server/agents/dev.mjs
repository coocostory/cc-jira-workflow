/**
 * Dev Agent - 使用 LangChain createAgent API
 * 基于 langchain_agent_demo.js 的实现方式
 */

import { createAgent, tool } from "langchain";
import { ChatOpenAI } from "@langchain/openai";
import { z } from "zod";
import axios from "axios";
import path from "path";
import fs from "fs";
import { execSync } from "child_process";
import yauzl from "yauzl";
import { fileURLToPath } from "url";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// 动态导入 CommonJS 模块
const db = await import("../db.js").then(m => m.default || m);
const config = await import("../config.js").then(m => m.default || m);

// ==================== 工作目录配置 ====================
const WORK_DIR = path.resolve(__dirname, "dev", "work");
if (!fs.existsSync(WORK_DIR)) {
  fs.mkdirSync(WORK_DIR, { recursive: true });
}

// ==================== Agent 日志记录 ====================
const agentLogs = new Map();

function startLogSession(issueId) {
  const sessionId = `${issueId}-${Date.now()}`;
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
      await db.saveAgentLog(session.issueId, "dev", round, {
        turns: session.turns,
        startTime: session.startTime,
        endTime: Date.now()
      });
      agentLogs.delete(sessionId);
    } catch (error) {
      console.error("[Dev Agent] 保存日志失败:", error);
    }
  }
}

// ==================== 模型配置 ====================
const modelConfig = config.model.dev;
const model = new ChatOpenAI({
  model: modelConfig.model,
  apiKey: modelConfig.apiKey,
  configuration: { baseURL: modelConfig.baseURL },
  temperature: modelConfig.temperature
});

// ==================== 工具定义 ====================

const downloadLog = tool(
  async ({ url }) => {
    const allowedHosts = config.devTools.download.allowedHosts;
    const isAllowed = allowedHosts.some(host => url.includes(host));
    if (!isAllowed) return `错误：安全限制 - 不允许访问外部 URL`;

    const safeFilename = path.basename(url).split("?")[0];
    const localPath = path.join(WORK_DIR, safeFilename);

    try {
      const response = await axios({
        method: "GET",
        url,
        responseType: "arraybuffer",
        maxContentLength: config.devTools.download.maxSize,
        timeout: config.devTools.download.timeout
      });
      fs.writeFileSync(localPath, response.data);
      return `已下载: ${safeFilename}`;
    } catch (error) {
      return `下载失败: ${error.message}`;
    }
  },
  {
    name: "download_log",
    description: "从文件服务器下载日志文件",
    schema: z.object({
      url: z.string().describe("日志文件 URL")
    })
  }
);

const readLog = tool(
  async ({ filename }) => {
    const safeFilename = path.basename(filename);
    const localPath = path.join(WORK_DIR, safeFilename);
    if (!fs.existsSync(localPath)) return `文件不存在: ${filename}`;

    let content = fs.readFileSync(localPath, "utf-8");
    if (content.length > 50000) {
      content = content.slice(0, 50000) + "\n... (已截断)";
    }
    return content;
  },
  {
    name: "read_log",
    description: "读取文本日志文件内容",
    schema: z.object({
      filename: z.string().describe("文件名")
    })
  }
);

const extractZip = tool(
  async ({ filename }) => {
    const safeFilename = path.basename(filename);
    const zipPath = path.join(WORK_DIR, safeFilename);
    if (!fs.existsSync(zipPath)) return `文件不存在: ${filename}`;

    return new Promise((resolve) => {
      const contents = [];
      yauzl.open(zipPath, { lazyEntries: true }, (err, zipfile) => {
        if (err) return resolve(`解压失败: ${err.message}`);
        zipfile.readEntry();
        zipfile.on("entry", (entry) => {
          if (/\/$/.test(entry.fileName)) {
            zipfile.readEntry();
          } else {
            zipfile.openReadStream(entry, (err, readStream) => {
              if (err) return resolve(`读取失败: ${err.message}`);
              let chunks = "";
              readStream.on("data", (c) => chunks += c.toString());
              readStream.on("end", () => {
                contents.push(`--- ${entry.fileName} ---\n${chunks.slice(0, 20000)}`);
                zipfile.readEntry();
              });
            });
          }
        });
        zipfile.on("end", () => resolve(contents.join("\n\n") || "zip 为空"));
      });
    });
  },
  {
    name: "extract_zip",
    description: "解压 zip 文件并读取内容",
    schema: z.object({
      filename: z.string().describe("zip 文件名")
    })
  }
);

const listFiles = tool(
  async ({}) => {
    const files = fs.readdirSync(WORK_DIR);
    if (files.length === 0) return "工作目录为空";
    return `文件列表:\n${files.map(f => `  - ${f}`).join("\n")}`;
  },
  {
    name: "list_files",
    description: "列出工作目录中的所有文件",
    schema: z.object({})
  }
);

const bashTool = tool(
  async ({ command }) => {
    const bashConfig = config.devTools.bash;
    if (!bashConfig.enabled) return "Bash 工具已禁用";

    const cmdName = command.trim().split(/\s+/)[0];

    // 安全检查
    for (const blocked of bashConfig.blockedCommands) {
      if (cmdName === blocked || command.includes(`| ${blocked}`) ||
          command.includes(`;${blocked}`) || command.includes(`&& ${blocked}`)) {
        return `命令 "${blocked}" 被禁止`;
      }
    }

    try {
      const result = execSync(command, {
        cwd: WORK_DIR,
        timeout: bashConfig.timeout,
        maxBuffer: 100 * 1024,
        encoding: "utf-8"
      });
      return (result || "(无输出)").slice(0, 20000);
    } catch (error) {
      return error.killed ? "命令超时" : (error.stderr || error.message);
    }
  },
  {
    name: "bash",
    description: "执行 Bash 命令（只读）。允许: ls, cat, grep, head, tail, find, wc 等",
    schema: z.object({
      command: z.string().describe("要执行的命令")
    })
  }
);

const tools = [downloadLog, readLog, extractZip, listFiles, bashTool];

// ==================== 创建 Agent ====================

const devAgent = createAgent({
  model,
  tools,
  systemPrompt: `你是一名资深研发工程师。

【工作流程】
1. 使用 list_files 查看文件
2. 使用 download_log 下载日志
3. 使用 read_log 读取文本日志或 extract_zip 解压
4. 使用 bash 命令分析（如 grep, head, tail）
5. 分析后给出结论

【结论】Fix / WF / Cannot Reproduce
【理由】...分析过程...
【证据】...关键日志...`
});

// ==================== 辅助函数 ====================

function extractLogUrls(text) {
  const urlRegex = /https?:\/\/[^\s\]]+/g;
  return (text.match(urlRegex) || []).filter(url =>
    config.devTools.download.allowedHosts.some(h => url.includes(h))
  );
}

function parseAnalysis(text) {
  const decisionMatch = text.match(/【结论】([^\n]+)/);
  const reasonMatch = text.match(/【理由】([\s\S]+?)(?=【证据】|$)/);
  const evidenceMatch = text.match(/【证据】([\s\S]+)$/);
  return {
    decision: decisionMatch ? decisionMatch[1].trim() : "Cannot Reproduce",
    reason: reasonMatch ? reasonMatch[1].trim() : text,
    evidence: evidenceMatch ? evidenceMatch[1].trim() : ""
  };
}

// ==================== Agent 执行 ====================

async function runAgent(key, description, logUrls, previousContext = "", logSessionId = null) {
  const userMessage = `${previousContext}

分析问题：
【Key】${key}
【描述】${description}
${logUrls.length > 0 ? `【日志】${logUrls.join("\n")}` : "（无日志）"}`;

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
  const stream = await devAgent.stream(
    { messages: [{ role: "user", content: userMessage }] },
    { streamMode: "values" }
  );

  let finalContent = "";
  let turnCount = 0;

  for await (const chunk of stream) {
    const latestMessage = chunk.messages[chunk.messages.length - 1];
    turnCount++;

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
      console.log(`[Dev Agent] 调用工具: ${latestMessage.tool_calls.map(tc => tc.name).join(", ")}`);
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

async function analyzeIssue(issueId, key, description) {
  console.log(`[Dev Agent] Analyzing issue ${key}...`);

  try {
    const round = await db.getAnalysisRound(issueId);
    await db.addMessage(issueId, "dev", "正在分析问题...", "status", round);

    // 启动日志会话
    const logSessionId = startLogSession(issueId);

    const logUrls = extractLogUrls(description);
    const analysis = await runAgent(key, description, logUrls, "", logSessionId);
    const { decision, reason, evidence } = parseAnalysis(analysis);

    await db.updateIssueAssignee(issueId, "qa");
    const content = `【分析结论】${decision}\n\n【分析理由】${reason}\n\n【证据】${evidence || "无"}`;
    await db.addMessage(issueId, "dev", content, "analysis", round);

    console.log(`[Dev Agent] Issue ${key} analyzed: ${decision} (round ${round})`);

    // 保存日志到数据库
    await saveLogSession(logSessionId, round);

    const qaAgent = await import("./qa.mjs");
    qaAgent.reviewIssue(issueId, content);

  } catch (error) {
    console.error(`[Dev Agent] Error:`, error);
    await db.addMessage(issueId, "dev", `分析失败: ${error.message}`, "error");
  }
}

async function reanalyzeIssue(issueId, rejectionReason) {
  const issue = await db.getIssue(issueId);
  const messages = await db.getMessages(issueId);
  const previous = messages.filter(m => m.type === "analysis").map(m => m.content).join("\n\n");
  const round = await db.getAnalysisRound(issueId);

  console.log(`[Dev Agent] Re-analyzing issue ${issue.key}...`);

  try {
    await db.addMessage(issueId, "dev", "正在重新分析...", "status");

    // 启动日志会话
    const logSessionId = startLogSession(issueId);

    const context = `测试反馈：${rejectionReason}\n\n之前分析：\n${previous}`;
    const analysis = await runAgent(issue.key, issue.description, [], context, logSessionId);
    const { decision, reason, evidence } = parseAnalysis(analysis);

    await db.updateIssueAssignee(issueId, "qa");
    const content = `【重新分析结论】${decision}\n\n【分析理由】${reason}\n\n【证据】${evidence || "无"}`;
    await db.addMessage(issueId, "dev", content, "analysis");

    console.log(`[Dev Agent] Issue ${issue.key} re-analyzed: ${decision}`);

    // 保存日志到数据库
    await saveLogSession(logSessionId, round);

    const qaAgent = await import("./qa.mjs");
    qaAgent.reviewIssue(issueId, content);

  } catch (error) {
    console.error(`[Dev Agent] Re-analyze error:`, error);
    await db.addMessage(issueId, "dev", `重新分析失败: ${error.message}`, "error");
  }
}

export { analyzeIssue, reanalyzeIssue, WORK_DIR };
