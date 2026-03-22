/**
 * LangChain Agent 单文件示例
 * 演示如何创建和使用 Agent，包括工具定义、动态选择和流式输出
 *
 * 使用本地 Qwen3.5-9B-MLX-4bit 模型 (通过 omlx)
 *
 * 前置要求：
 * 1. 安装 omlx: https://github.com/ml-explore/mlx-examples/tree/main/llms/omlx
 * 2. 启动 omlx 服务: omlx serve
 *
 * 运行方式：
 * npm install langchain @langchain/openai zod
 * node langchain_agent_demo.js
 */

import { createAgent, tool, dynamicSystemPromptMiddleware } from "langchain";
import { ChatOpenAI } from "@langchain/openai";
import { z } from "zod";

// ============================================
// 1. 定义工具 (Tools)
// ============================================

// 搜索工具
const search = tool(
  ({ query }) => {
    console.log(`  [搜索工具] 查询: ${query}`);
    return `找到关于 "${query}" 的 3 篇相关文章`;
  },
  {
    name: "search",
    description: "搜索信息，返回相关结果",
    schema: z.object({
      query: z.string().describe("要搜索的关键词"),
    }),
  }
);

// 天气工具
const getWeather = tool(
  ({ location }) => {
    console.log(`  [天气工具] 查询地点: ${location}`);
    const weatherData = {
      "北京": "晴天，22°C",
      "上海": "多云，25°C",
      "深圳": "小雨，28°C",
    };
    return weatherData[location] || `${location}: 晴天，20°C`;
  },
  {
    name: "get_weather",
    description: "获取指定地点的天气信息",
    schema: z.object({
      location: z.string().describe("要查询天气的地点"),
    }),
  }
);

// 计算器工具
const calculator = tool(
  ({ expression }) => {
    console.log(`  [计算器] 计算: ${expression}`);
    try {
      // 注意：生产环境应使用更安全的求值方式
      const result = Function(`"use strict"; return (${expression})`)();
      return String(result);
    } catch (e) {
      return `计算错误: ${e.message}`;
    }
  },
  {
    name: "calculator",
    description: "执行数学计算，支持加减乘除等基本运算",
    schema: z.object({
      expression: z.string().describe("要计算的数学表达式，如 '2 + 2' 或 '10 * 5'"),
    }),
  }
);

// ============================================
// 2. 创建模型实例
// ============================================
// 使用本地 Qwen3.5-9B-MLX-4bit 模型 (omlx 兼容 OpenAI API)
// omlx 服务默认地址: http://localhost:8080/v1

const model = new ChatOpenAI({
  model: "Qwen3.5-9B-MLX-4bit",
  temperature: 0.1,
  apiKey: "not-needed",           // omlx 不需要真实的 API key
  configuration: {
    baseURL: "http://localhost:8000/v1",  // omlx 服务地址
  },
});

// ============================================
// 3. 创建 Agent (静态工具)
// ============================================

const basicAgent = createAgent({
  model,
  tools: [search, getWeather, calculator],
  systemPrompt: "你是一个有用的助手。能够搜索信息、查询天气和进行数学计算。请简洁准确地回答问题。",
});

// ============================================
// 4. 带动态系统提示的 Agent
// ============================================

const contextSchema = z.object({
  userRole: z.enum(["expert", "beginner"]).optional(),
});

const dynamicAgent = createAgent({
  model,
  tools: [search, calculator],
  stateSchema: contextSchema,
  middleware: [
    dynamicSystemPromptMiddleware((state, runtime) => {
      const userRole = runtime.context?.userRole || "normal";
      const basePrompt = "你是一个技术助手。";

      if (userRole === "expert") {
        return `${basePrompt} 提供详细的技术解答，可以使用专业术语。`;
      } else if (userRole === "beginner") {
        return `${basePrompt} 用简单的语言解释概念，避免使用专业术语，多用例子。`;
      }
      return basePrompt;
    }),
  ],
});

// ============================================
// 5. 结构化输出 Agent
// ============================================

const ContactInfo = z.object({
  name: z.string().describe("联系人姓名"),
  email: z.string().describe("电子邮件地址"),
  phone: z.string().describe("电话号码"),
});

const extractionAgent = createAgent({
  model,
  responseFormat: ContactInfo,
  systemPrompt: "从文本中提取联系信息",
});

// ============================================
// 6. 运行示例
// ============================================

async function runExamples() {
  console.log("==========================================");
  console.log(" LangChain Agent 示例演示 (Qwen3.5-9B-MLX-4bit via omlx)");
  console.log("==========================================\n");

  // 示例 1: 基础 Agent 调用
  console.log("【示例 1】基础 Agent - 查询天气");
  console.log("用户: 北京今天天气怎么样？\n");

  const result1 = await basicAgent.invoke({
    messages: [{ role: "user", content: "北京今天天气怎么样？" }],
  });
  console.log("\nAgent 回复:", result1.messages[result1.messages.length - 1].content);

  console.log("\n" + "=".repeat(50) + "\n");

  // 示例 2: 多工具协作
  console.log("【示例 2】多工具协作 - 搜索并计算");
  console.log("用户: 搜索 iPhone 价格，然后计算买两台需要多少钱\n");

  const result2 = await basicAgent.invoke({
    messages: [{
      role: "user",
      content: "搜索 iPhone 的价格，然后告诉我买两台需要多少钱。假设 iPhone 价格是 6999 元。"
    }],
  });
  console.log("\nAgent 回复:", result2.messages[result2.messages.length - 1].content);

  console.log("\n" + "=".repeat(50) + "\n");

  // 示例 3: 流式输出
  console.log("【示例 3】流式输出 - 实时查看 Agent 思考过程");
  console.log("用户: 帮我搜索人工智能的最新进展，并做个总结\n");

  const stream = await basicAgent.stream(
    {
      messages: [{
        role: "user",
        content: "帮我搜索人工智能的最新进展，并做个总结"
      }],
    },
    { streamMode: "values" }
  );

  for await (const chunk of stream) {
    const latestMessage = chunk.messages[chunk.messages.length - 1];
    if (latestMessage?.content) {
      console.log(`📝 Agent: ${latestMessage.content}`);
    } else if (latestMessage?.tool_calls) {
      const toolCallNames = latestMessage.tool_calls.map((tc) => tc.name);
      console.log(`🔧 调用工具: ${toolCallNames.join(", ")}`);
    }
  }

  console.log("\n" + "=".repeat(50) + "\n");

  // 示例 4: 动态系统提示
  console.log("【示例 4】动态系统提示 - 针对专家用户的回复");

  const result4 = await dynamicAgent.invoke(
    { messages: [{ role: "user", content: "解释什么是递归" }] },
    { context: { userRole: "expert" } }
  );
  console.log("专家模式回复:", result4.messages[result4.messages.length - 1].content);

  console.log("\n" + "=".repeat(50) + "\n");

  console.log("【示例 4续】动态系统提示 - 针对初学者的回复");

  const result5 = await dynamicAgent.invoke(
    { messages: [{ role: "user", content: "解释什么是递归" }] },
    { context: { userRole: "beginner" } }
  );
  console.log("初学者模式回复:", result5.messages[result5.messages.length - 1].content);

  console.log("\n" + "=".repeat(50) + "\n");

  // 示例 5: 结构化输出
  console.log("【示例 5】结构化输出 - 提取联系信息");

  const result6 = await extractionAgent.invoke({
    messages: [{
      role: "user",
      content: "从这段文本提取联系信息：请联系张三，邮箱是 zhangsan@example.com，电话 138-1234-5678"
    }],
  });
  console.log("提取的结构化数据:", JSON.stringify(result6.structuredResponse, null, 2));

  console.log("\n==========================================");
  console.log(" 所有示例运行完毕！");
  console.log("==========================================");
}

// 运行示例
runExamples().catch(console.error);
