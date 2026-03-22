/**
 * CC 系统配置文件
 */

module.exports = {
  // ==================== 服务端口配置 ====================
  ports: {
    backend: 3000,      // 主后端服务
    mockApi: 3001,      // 模拟 JIRA API
    fileServer: 3002,   // 文件服务器
  },

  // ==================== 模型配置 ====================
  model: {
    // Dev Agent 使用的模型
    dev: {
      model: 'Qwen3.5-2B-6bit',
      apiKey: 'not-needed',
      baseURL: 'http://localhost:8000/v1',
      temperature: 0.2,
    },
    // QA Agent 使用的模型
    qa: {
      model: 'Qwen3.5-2B-6bit',
      apiKey: 'not-needed',
      baseURL: 'http://localhost:8000/v1',
      temperature: 0.1,  // QA 需要更保守的判断
    },
  },

  // ==================== Agent 工作目录配置 ====================
  workDirs: {
    dev: './server/agents/dev/work',
    qa: './server/agents/qa/work',
    logs: './logs',
  },

  // ==================== Dev Agent 工具配置 ====================
  devTools: {
    // 文件下载配置
    download: {
      allowedHosts: ['localhost:3002'],
      maxSize: 50 * 1024 * 1024,  // 50MB
      timeout: 30000,             // 30秒
    },
    // 文件读取配置
    readFile: {
      maxContentLength: 50000,    // 50KB
    },
    // Bash 工具配置
    bash: {
      enabled: true,
      // 允许的命令前缀（白名单）
      allowedCommands: [
        'ls', 'cat', 'head', 'tail', 'grep', 'find', 'wc',
        'pwd', 'echo', 'file', 'stat', 'du', 'tree',
        'unzip', 'tar', 'gunzip', 'zcat',
        'awk', 'sed', 'cut', 'sort', 'uniq',
      ],
      // 禁止的命令（黑名单）
      blockedCommands: [
        'rm', 'mv', 'cp', 'chmod', 'chown',
        'curl', 'wget', 'nc', 'telnet',
        'sudo', 'su', 'passwd',
        'kill', 'pkill', 'killall',
        'fdisk', 'mkfs', 'mount', 'umount',
        'iptables', 'firewall-cmd',
        'crontab', 'systemctl', 'service',
        'eval', 'exec', 'source',
      ],
      // 工作目录限制
      restrictToWorkDir: true,
      timeout: 10000,  // 10秒超时
    },
  },

  // ==================== QA Agent 工具配置 ====================
  qaTools: {
    // QA 不能访问文件系统，只能查看数据库
    canAccessFiles: false,
    canAccessDatabase: true,
  },

  // ==================== Agent 行为配置 ====================
  agent: {
    // Dev Agent 最大工具调用轮次
    devMaxTurns: 15,
    // QA Agent 最大工具调用轮次
    qaMaxTurns: 5,
    // 审批升级阈值
    escalationThreshold: 2,
  },

  // ==================== 日志配置 ====================
  logging: {
    level: 'info',
    // 是否输出工具调用详情
    logToolCalls: true,
  },
};
