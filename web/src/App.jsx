import { useState, useEffect } from 'react';
import { Plus, MessageSquare, AlertCircle, CheckCircle, Clock, XCircle, Sparkles, RefreshCw, FileText, ChevronRight, ChevronDown, X, Eye, Zap } from 'lucide-react';
import axios from 'axios';

const API_BASE = 'http://localhost:3000';

// 状态组件 - 黑暗风格
const StatusBadge = ({ status }) => {
  const styles = {
    Open: 'bg-amber-500/20 text-amber-400 border-amber-500/30',
    'In Progress': 'bg-blue-500/20 text-blue-400 border-blue-500/30',
    Resolved: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
    Closed: 'bg-zinc-500/20 text-zinc-400 border-zinc-500/30',
    Escalated: 'bg-rose-500/20 text-rose-400 border-rose-500/30'
  };

  const icons = {
    Open: <Clock size={12} />,
    'In Progress': <MessageSquare size={12} />,
    Resolved: <CheckCircle size={12} />,
    Closed: <CheckCircle size={12} />,
    Escalated: <AlertCircle size={12} />
  };

  return (
    <span className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium border ${styles[status] || styles.Open}`}>
      {icons[status]}
      {status}
    </span>
  );
};

// Issue 列表项 - 黑暗卡片
const IssueItem = ({ issue, onClick }) => {
  const getStatusColor = (status) => {
    switch (status) {
      case 'Open': return 'text-amber-400';
      case 'Resolved': return 'text-emerald-400';
      case 'Closed': return 'text-zinc-500';
      case 'Escalated': return 'text-rose-400';
      default: return 'text-blue-400';
    }
  };

  const displayName = issue.title?.match(/Title: ([^\n]+)/)?.[1] || issue.key;

  return (
    <div
      onClick={onClick}
      className="group relative p-5 bg-zinc-900/50 backdrop-blur-sm rounded-xl border border-zinc-800 hover:border-zinc-700 hover:bg-zinc-900/80 cursor-pointer transition-all duration-300 overflow-hidden"
    >
      {/* 发光效果 */}
      <div className="absolute inset-0 bg-gradient-to-r from-blue-500/0 via-blue-500/5 to-purple-500/0 opacity-0 group-hover:opacity-100 transition-opacity duration-500" />

      <div className="relative flex items-center justify-between">
        <div className="flex items-center gap-4">
          <div className={`p-2.5 rounded-lg bg-zinc-800/50 ${getStatusColor(issue.status)}`}>
            {issue.status === 'Open' && <Clock size={20} />}
            {issue.status === 'Resolved' && <CheckCircle size={20} />}
            {issue.status === 'Closed' && <CheckCircle size={20} />}
            {issue.status === 'Escalated' && <AlertCircle size={20} />}
          </div>
          <div>
            <div className="flex items-center gap-3">
              <span className="font-semibold text-white">{issue.key}</span>
            </div>
            <div className="text-sm text-zinc-400 mt-0.5">{displayName}</div>
          </div>
        </div>
        <StatusBadge status={issue.status} />
      </div>

      <div className="relative mt-4 flex items-center gap-4 text-xs text-zinc-500">
        <span className="flex items-center gap-1.5">
          <span className={`w-2 h-2 rounded-full ${issue.assignee === 'dev' ? 'bg-blue-400' : 'bg-purple-400'}`}></span>
          {issue.assignee === 'dev' ? '研发工程师' : issue.assignee === 'qa' ? '测试工程师' : issue.assignee}
        </span>
        <span>{new Date(issue.created_at).toLocaleString('zh-CN')}</span>
      </div>
    </div>
  );
};

// Agent 日志查看器组件
const AgentLogViewer = ({ issueId, agentType, onClose }) => {
  const [logs, setLogs] = useState(null);
  const [loading, setLoading] = useState(true);
  const [expandedNodes, setExpandedNodes] = useState({});

  useEffect(() => {
    const fetchLogs = async () => {
      try {
        const res = await axios.get(`${API_BASE}/api/issues/${issueId}/agent-logs/${agentType}`);
        setLogs(res.data);
      } catch (error) {
        console.error('获取日志失败:', error);
        setLogs(null);
      } finally {
        setLoading(false);
      }
    };
    fetchLogs();
  }, [issueId, agentType]);

  const toggleNode = (nodeId) => {
    setExpandedNodes(prev => ({
      ...prev,
      [nodeId]: !prev[nodeId]
    }));
  };

  const renderJsonValue = (value, depth = 0) => {
    if (value === null || value === undefined) {
      return <span className="text-zinc-500">null</span>;
    }
    if (typeof value === 'string') {
      // 如果是长文本，显示为多行
      if (value.length > 100) {
        return (
          <pre className="text-emerald-400 whitespace-pre-wrap text-xs bg-zinc-900/50 p-2 rounded mt-1 max-h-60 overflow-y-auto">
            {value}
          </pre>
        );
      }
      return <span className="text-emerald-400">"{value}"</span>;
    }
    if (typeof value === 'number') {
      return <span className="text-amber-400">{value}</span>;
    }
    if (typeof value === 'boolean') {
      return <span className="text-purple-400">{value.toString()}</span>;
    }
    if (Array.isArray(value)) {
      return (
        <span className="text-zinc-400">
          [{value.length} items]
        </span>
      );
    }
    if (typeof value === 'object') {
      return <span className="text-zinc-400">{'{...}'}</span>;
    }
    return String(value);
  };

  const renderTreeNode = (node, depth = 0, index = 0, parentId = 'root') => {
    const nodeId = node.id || `${parentId}-${depth}-${index}-${node.type}-${node.label}`;
    const isExpanded = expandedNodes[nodeId];
    const hasChildren = node.children && node.children.length > 0;
    const hasLongValue = typeof node.value === 'string' && node.value.length > 50;
    const isExpandable = hasChildren || hasLongValue;

    const getNodeIcon = () => {
      switch (node.type) {
        case 'input': return '📥';
        case 'output': return '📤';
        case 'tool_call': return '🔧';
        case 'tool_result': return '📋';
        case 'message': return '💬';
        case 'system': return '⚙️';
        default: return '📝';
      }
    };

    const getNodeColor = () => {
      switch (node.type) {
        case 'input': return 'text-blue-400';
        case 'output': return 'text-emerald-400';
        case 'tool_call': return 'text-amber-400';
        case 'tool_result': return 'text-purple-400';
        case 'message': return 'text-cyan-400';
        case 'system': return 'text-zinc-400';
        default: return 'text-zinc-300';
      }
    };

    return (
      <div key={nodeId} className="select-none">
        <div
          className={`flex items-center gap-2 py-1.5 px-2 rounded hover:bg-zinc-800/50 ${isExpandable ? 'cursor-pointer' : ''} ${depth > 0 ? 'ml-4' : ''}`}
          onClick={() => isExpandable && toggleNode(nodeId)}
        >
          {isExpandable ? (
            isExpanded ? <ChevronDown size={14} className="text-zinc-500" /> : <ChevronRight size={14} className="text-zinc-500" />
          ) : (
            <span className="w-3.5" />
          )}
          <span className="text-sm">{getNodeIcon()}</span>
          <span className={`text-sm font-medium ${getNodeColor()}`}>{node.label}</span>
          {node.value !== undefined && !isExpanded && (
            <span className="text-xs text-zinc-500 ml-2 truncate max-w-md">
              {typeof node.value === 'string' && node.value.length > 50
                ? node.value.slice(0, 50) + '...'
                : renderJsonValue(node.value)}
            </span>
          )}
        </div>
        {isExpanded && (
          <div className={`border-l border-zinc-700 ml-4 pl-2`}>
            {/* 展开后显示完整的 value */}
            {hasLongValue && (
              <pre className="text-emerald-400 whitespace-pre-wrap text-xs bg-zinc-900/50 p-3 rounded mt-1 mb-2 max-h-96 overflow-y-auto border border-zinc-700/50">
                {node.value}
              </pre>
            )}
            {/* 渲染子节点 */}
            {hasChildren && node.children.map((child, idx) => renderTreeNode(child, depth + 1, idx, nodeId))}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="fixed inset-0 bg-black/90 backdrop-blur-sm flex items-center justify-center p-4 z-[60]">
      <div className="bg-zinc-900 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[85vh] overflow-hidden flex flex-col border border-zinc-700">
        {/* Header */}
        <div className="p-4 border-b border-zinc-700 bg-zinc-800/50 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-gradient-to-br from-amber-500 to-orange-600 rounded-lg">
              <FileText size={18} className="text-white" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-white">
                {agentType === 'dev' ? '👨‍💻 研发 Agent 日志' : '🔍 测试 Agent 日志'}
              </h3>
              <p className="text-xs text-zinc-400">Issue ID: {issueId}</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 hover:bg-zinc-700 rounded-lg transition-colors text-zinc-400 hover:text-white"
          >
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {loading ? (
            <div className="flex items-center justify-center py-12">
              <div className="w-8 h-8 border-2 border-zinc-600 border-t-amber-500 rounded-full animate-spin" />
            </div>
          ) : !logs ? (
            <div className="text-center py-12 text-zinc-500">
              <FileText size={48} className="mx-auto mb-3 opacity-50" />
              <p>暂无日志记录</p>
            </div>
          ) : (
            <div className="space-y-4">
              {logs.turns && logs.turns.length > 0 ? (
                logs.turns.map((turnGroup, idx) => (
                  <div key={idx} className="bg-zinc-800/50 rounded-xl p-4 border border-zinc-700">
                    <div className="flex items-center gap-2 mb-3">
                      <span className="px-2 py-1 bg-purple-500/20 text-purple-400 rounded text-xs font-bold">
                        Round {turnGroup.round || idx + 1}
                      </span>
                    </div>
                    {turnGroup.turns && turnGroup.turns.map((turn, turnIdx) => (
                      <div key={turnIdx} className="mb-4 last:mb-0">
                        <div className="flex items-center gap-2 mb-2">
                          <span className="px-2 py-0.5 bg-amber-500/20 text-amber-400 rounded text-xs">
                            Turn {turnIdx + 1}
                          </span>
                        </div>
                        {renderTreeNode(turn, 0, turnIdx, `round-${idx}-turn`)}
                      </div>
                    ))}
                  </div>
                ))
              ) : (
                <div className="text-center text-zinc-500 py-8">
                  <p>暂无日志记录</p>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

// Issue 详情页 - 黑暗弹窗
const IssueDetail = ({ issue, messages, onClose, onClosed, onRefresh }) => {
  const [loading, setLoading] = useState(false);
  const [reanalyzing, setReanalyzing] = useState(false);
  const [showAgentLog, setShowAgentLog] = useState(null);

  const handleClosed = async () => {
    if (issue.status !== 'Resolved') {
      alert('只能 Closed 已 Resolved 的问题');
      return;
    }
    setLoading(true);
    try {
      await axios.patch(`${API_BASE}/api/issues/${issue.id}`, { status: 'Closed' });
      onClosed();
    } catch (error) {
      alert('操作失败: ' + error.message);
    }
    setLoading(false);
  };

  const handleReanalyze = async () => {
    if (!confirm('确定要重新分析吗？将开始新一轮的分析，')) return;
    setReanalyzing(true);
    try {
      await axios.post(`${API_BASE}/api/issues/${issue.id}/reanalyze`);
      onRefresh();
    } catch (error) {
      alert('重新分析失败: ' + error.message);
    }
    setReanalyzing(false);
  };

  const formatDescription = (text) => {
    return text.split('\n').map((line, i) => (
      <p key={i} className="whitespace-pre-wrap">{line}</p>
    ));
  };

  // 按轮次分组消息
  const groupMessagesByRound = (msgs) => {
    if (!msgs || msgs.length === 0) return {};
    const groups = {};
    msgs.forEach(msg => {
      const round = msg.round || 1;
      if (!groups[round]) groups[round] = [];
      groups[round].push(msg);
    });
    return groups;
  };

  const messageGroups = groupMessagesByRound(messages);
  const maxRound = Math.max(...Object.keys(messageGroups).map(Number), 1);

  const getMessageConfig = (type, sender) => {
    const isDev = sender === 'dev';

    if (type === 'analysis') {
      return {
        bubbleColor: isDev ? 'bg-blue-600' : 'bg-blue-600',
        label: '分析报告',
        labelColor: 'text-blue-400',
        icon: isDev ? '👨‍💻' : '📊'
      };
    }
    if (type === 'approval') {
      return {
        bubbleColor: 'bg-emerald-600',
        label: '审批通过',
        labelColor: 'text-emerald-400',
        icon: '✅'
      };
    }
    if (type === 'rejection') {
      return {
        bubbleColor: 'bg-amber-600',
        label: '要求重审',
        labelColor: 'text-amber-400',
        icon: '🔄'
      };
    }
    if (type === 'escalated') {
      return {
        bubbleColor: 'bg-rose-600',
        label: '已升级',
        labelColor: 'text-rose-400',
        icon: '⬆️'
      };
    }
    if (type === 'error') {
      return {
        bubbleColor: 'bg-red-600',
        label: '错误',
        labelColor: 'text-red-400',
        icon: '❌'
      };
    }
    if (type === 'status') {
      return {
        bubbleColor: isDev ? 'bg-zinc-700' : 'bg-zinc-700',
        label: isDev ? '处理中' : '审核中',
        labelColor: 'text-zinc-400',
        icon: '⏳'
      };
    }
    if (type === 'divider') {
      return {
        bubbleColor: 'bg-zinc-800',
        label: '分界线',
        labelColor: 'text-zinc-500',
        icon: '➖'
      };
    }
    return {
      bubbleColor: isDev ? 'bg-blue-600' : 'bg-purple-600',
      label: isDev ? '研发工程师' : '测试工程师',
      labelColor: isDev ? 'text-blue-400' : 'text-purple-400',
      icon: isDev ? '👨‍💻' : '🔍'
    };
  };

  const renderMessages = (msgs, round) => {
    return msgs.map((msg) => {
      if (msg.type === 'divider') {
        return (
          <div key={msg.id} className="relative py-8">
            <div className="absolute inset-0 flex items-center">
              <div className="w-full border-t-2 border-dashed border-zinc-600"></div>
            </div>
            <div className="relative flex justify-center">
              <span className="px-4 bg-zinc-900 text-zinc-500 text-sm font-medium">
                {msg.content}
              </span>
            </div>
          </div>
        );
      }

      const config = getMessageConfig(msg.type, msg.sender);
      const isDev = msg.sender === 'dev';
      const isStatus = msg.type === 'status';

      return (
        <div
          key={msg.id}
          className={`flex gap-3 ${isDev ? 'justify-end' : 'justify-start'}`}
        >
          {!isDev && (
            <div className="flex-shrink-0 relative group">
              <div className={`w-10 h-10 rounded-full ${config.bubbleColor} flex items-center justify-center text-lg`}>
                {config.icon}
              </div>
              {/* 日志查看按钮 */}
              <button
                onClick={() => setShowAgentLog(isDev ? 'dev' : 'qa')}
                className="absolute -right-1 -bottom-1 w-5 h-5 bg-zinc-700 hover:bg-zinc-600 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                title="查看 Agent 日志"
              >
                <Eye size={10} className="text-zinc-300" />
              </button>
            </div>
          )}

          <div className={`max-w-[70%] ${isDev ? 'flex flex-col items-end' : 'flex flex-col items-start'}`}>
            <div className={`flex items-center gap-2 mb-1.5 ${isDev ? 'flex-row-reverse' : 'flex-row'}`}>
              <span className={`text-sm font-medium ${config.labelColor}`}>
                {isDev ? '👨‍💻 研发工程师' : '🔍 测试工程师'}
              </span>
              <span className={`text-xs px-2 py-0.5 rounded-full ${isStatus ? 'bg-zinc-700 text-zinc-400' : config.labelColor.replace('text-', 'bg-').replace('-400', '/20') + ' ' + config.labelColor}`}>
                {config.label}
              </span>
            </div>

            <div className={`${isDev ? config.bubbleColor : 'bg-zinc-800'} rounded-2xl px-4 py-3 shadow-lg`}>
              <div className="text-sm text-white whitespace-pre-wrap leading-relaxed">
                {msg.content}
              </div>
            </div>

            <span className="text-xs text-zinc-500 mt-1">
              {new Date(msg.created_at).toLocaleString('zh-CN')}
            </span>
          </div>

          {isDev && (
            <div className="flex-shrink-0 relative group">
              <div className={`w-10 h-10 rounded-full ${config.bubbleColor} flex items-center justify-center text-lg`}>
                {config.icon}
              </div>
              {/* 日志查看按钮 */}
              <button
                onClick={() => setShowAgentLog(isDev ? 'dev' : 'qa')}
                className="absolute -right-1 -bottom-1 w-5 h-5 bg-zinc-700 hover:bg-zinc-600 rounded-full flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity"
                title="查看 Agent 日志"
              >
                <Eye size={10} className="text-zinc-300" />
              </button>
            </div>
          )}
        </div>
      );
    });
  };

  // 渲染第二轮分析后的语境按钮
  const renderRoundFooter = (round, roundMsgs) => {
    // 只在第二轮及以后的分析后显示按钮
    if (round < 2) return null;

    // 检查该轮次是否有分析消息
    const hasAnalysis = roundMsgs.some(m => m.type === 'analysis');
    if (!hasAnalysis) return null;

    return (
      <div className="mt-4 p-4 bg-zinc-800/30 rounded-xl border border-zinc-700/50">
        <div className="flex items-center gap-3">
          <div className="p-2 bg-amber-500/20 rounded-lg">
            <Zap size={18} className="text-amber-400" />
          </div>
          <div className="flex-1">
            <p className="text-sm text-zinc-300 font-medium">第二轮分析已完成</p>
            <p className="text-xs text-zinc-500 mt-0.5">等待测试工程师审核或进一步指示</p>
          </div>
          <button
            disabled
            className="px-4 py-2 bg-zinc-700/50 text-zinc-400 rounded-lg text-sm cursor-not-allowed border border-zinc-600"
          >
            等待审核中...
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-zinc-900 rounded-2xl shadow-2xl w-full max-w-4xl max-h-[90vh] overflow-hidden flex flex-col border border-zinc-800">
        {/* Header */}
        <div className="p-6 border-b border-zinc-800 bg-zinc-900/50">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-gradient-to-br from-blue-500 to-purple-600 rounded-xl">
                <Sparkles className="text-white" size={24} />
              </div>
              <div>
                <h2 className="text-2xl font-bold text-white">{issue.key}</h2>
                <div className="flex items-center gap-3 mt-2">
                  <StatusBadge status={issue.status} />
                  <span className="text-sm text-zinc-400">
                    {issue.assignee === 'dev' ? '👨‍💻 研发工程师' : '🔍 测试工程师'}
                  </span>
                  {maxRound > 1 && (
                    <span className="text-xs px-2 py-1 bg-purple-500/20 text-purple-400 rounded-full">
                      第 {maxRound} 轮分析
                    </span>
                  )}
                </div>
              </div>
            </div>
            <button
              onClick={onClose}
              className="p-2.5 hover:bg-zinc-800 rounded-xl transition-colors text-zinc-400 hover:text-white"
            >
              <XCircle size={28} />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* 原始问题 */}
          <div className="p-5 bg-gradient-to-r from-amber-500/10 to-orange-500/10 border border-amber-500/20 rounded-xl">
            <div className="flex items-center gap-2 mb-3">
              <span className="text-lg">📋</span>
              <h3 className="font-semibold text-amber-400">原始问题</h3>
            </div>
            <div className="text-sm text-zinc-300 whitespace-pre-wrap leading-relaxed">
              {formatDescription(issue.description)}
            </div>
          </div>

          {/* 聊天记录 - 按轮次分组 */}
          <div>
            <h3 className="flex items-center gap-2 font-semibold text-white mb-4">
              <span className="text-lg">💬</span>
              讨论记录
            </h3>
            <div className="space-y-4">
              {messages && messages.length > 0 ? (
                Object.entries(messageGroups)
                  .sort(([a], [b]) => Number(a) - Number(b))
                  .map(([round, roundMsgs]) => (
                    <div key={round}>
                      {Number(round) > 1 && (
                        <div className="relative py-6 mb-4">
                          <div className="absolute inset-0 flex items-center">
                            <div className="w-full border-t-2 border-dashed border-purple-500/50"></div>
                          </div>
                          <div className="relative flex justify-center">
                            <span className="px-4 bg-zinc-900 text-purple-400 text-sm font-bold flex items-center gap-2">
                              <RefreshCw size={14} />
                              第 {round} 轮分析
                            </span>
                          </div>
                        </div>
                      )}
                      <div className="space-y-4">
                        {renderMessages(roundMsgs, Number(round))}
                      </div>
                      {/* 第二轮分析后的语境按钮 */}
                      {renderRoundFooter(Number(round), roundMsgs)}
                    </div>
                  ))
              ) : (
                <div className="text-center text-zinc-500 py-12">
                  <MessageSquare size={48} className="mx-auto mb-3 opacity-50" />
                  <p>暂无讨论记录</p>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Footer */}
        <div className="p-5 border-t border-zinc-800 bg-zinc-900/50 space-y-3">
          {/* 重新分析按钮 - Open 状态可用 */}
          {issue.status === 'Open' && (
            <button
              onClick={handleReanalyze}
              disabled={reanalyzing}
              className="w-full py-3 bg-gradient-to-r from-purple-500 to-pink-600 text-white rounded-xl font-semibold hover:from-purple-600 hover:to-pink-700 disabled:opacity-50 transition-all duration-300 flex items-center justify-center gap-2"
            >
              <RefreshCw size={18} className={reanalyzing ? 'animate-spin' : ''} />
              {reanalyzing ? '启动中...' : '重新分析'}
            </button>
          )}

          {/* Closed 按钮 - Resolved 状态可用 */}
          {issue.status === 'Resolved' && (
            <button
              onClick={handleClosed}
              disabled={loading}
              className="w-full py-4 bg-gradient-to-r from-emerald-500 to-green-600 text-white rounded-xl font-semibold hover:from-emerald-600 hover:to-green-700 disabled:opacity-50 transition-all duration-300 flex items-center justify-center gap-2 shadow-lg shadow-emerald-500/25"
            >
              <CheckCircle size={20} />
              {loading ? '处理中...' : 'Closed 问题'}
            </button>
          )}
        </div>
      </div>

      {/* Agent 日志查看器 */}
      {showAgentLog && (
        <AgentLogViewer
          issueId={issue.id}
          agentType={showAgentLog}
          onClose={() => setShowAgentLog(null)}
        />
      )}
    </div>
  );
};

// 新增 Issue 对话框 - 黑暗风格
const AddIssueModal = ({ onClose, onAdd }) => {
  const [keys, setKeys] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const keyList = keys.split('\n').map(k => k.trim()).filter(k => k);
    if (keyList.length === 0) return;

    setLoading(true);
    try {
      await onAdd(keyList);
      onClose();
    } catch (error) {
      alert('添加失败: ' + error.message);
    }
    setLoading(false);
  };

  return (
    <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
      <div className="bg-zinc-900 rounded-2xl shadow-2xl w-full max-w-md border border-zinc-800">
        <div className="p-6 border-b border-zinc-800">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-br from-blue-500 to-purple-600 rounded-xl">
              <Plus className="text-white" size={20} />
            </div>
            <h2 className="text-xl font-bold text-white">新增 Issue</h2>
          </div>
        </div>
        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          <div>
            <label className="block text-sm font-medium text-zinc-300 mb-2.5">
              Issue Key（每行一个）
            </label>
            <textarea
              value={keys}
              onChange={(e) => setKeys(e.target.value)}
              className="w-full p-4 bg-zinc-800/50 border border-zinc-700 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 text-white placeholder-zinc-500 transition-all resize-none"
              rows={5}
              placeholder="TOS-101&#10;TOS-102&#10;TOS-103"
              required
            />
          </div>
          <div className="p-4 bg-zinc-800/30 rounded-xl border border-zinc-700/50">
            <p className="text-sm text-zinc-400">
              💡 可用的测试 Key: <span className="text-blue-400">TOS-101, TOS-102, TOS-103, TOS-104, TOS-105</span>
            </p>
          </div>
          <div className="flex gap-3 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-3.5 bg-zinc-800 text-zinc-300 rounded-xl font-medium hover:bg-zinc-700 transition-colors"
            >
              取消
            </button>
            <button
              type="submit"
              disabled={loading || !keys.trim()}
              className="flex-1 py-3.5 bg-gradient-to-r from-blue-500 to-purple-600 text-white rounded-xl font-medium hover:from-blue-600 hover:to-purple-700 disabled:opacity-50 transition-all flex items-center justify-center gap-2"
            >
              {loading ? (
                <>
                  <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  添加中...
                </>
              ) : (
                <>
                  <Plus size={18} />
                  添加
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// 主应用 - 黑暗风格
function App() {
  const [issues, setIssues] = useState([]);
  const [selectedIssue, setSelectedIssue] = useState(null);
  const [issueMessages, setIssueMessages] = useState([]);
  const [showAddModal, setShowAddModal] = useState(false);
  const [loading, setLoading] = useState(true);

  const fetchIssues = async () => {
    try {
      const res = await axios.get(`${API_BASE}/api/issues`);
      setIssues(res.data);
    } catch (error) {
      console.error('获取 Issue 列表失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const fetchIssueDetail = async (id) => {
    try {
      const targetId = id || selectedIssue?.id;
      if (!targetId) return;
      const res = await axios.get(`${API_BASE}/api/issues/${targetId}`);
      setSelectedIssue(res.data);
      setIssueMessages(res.data.messages || []);
    } catch (error) {
      console.error('获取 Issue 详情失败:', error);
    }
  };

  const addIssues = async (keys) => {
    await axios.post(`${API_BASE}/api/issues`, { keys });
    fetchIssues();
  };

  useEffect(() => {
    fetchIssues();
    const interval = setInterval(fetchIssues, 3000);
    return () => clearInterval(interval);
  }, []);

  useEffect(() => {
    if (selectedIssue) {
      const interval = setInterval(() => {
        fetchIssueDetail(selectedIssue.id);
      }, 2000);
      return () => clearInterval(interval);
    }
  }, [selectedIssue?.id]);

  const handleIssueClick = (issue) => {
    fetchIssueDetail(issue.id);
  };

  const handleClosed = () => {
    setSelectedIssue(null);
    fetchIssues();
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-zinc-950 via-zinc-900 to-black">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-zinc-950/80 backdrop-blur-xl border-b border-zinc-800/50">
        <div className="max-w-6xl mx-auto px-4 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-gradient-to-br from-blue-500 to-purple-600 rounded-xl">
              <Sparkles className="text-white" size={24} />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">CC 工作流系统</h1>
              <p className="text-xs text-zinc-500">Company Companion</p>
            </div>
          </div>
          <button
            onClick={() => setShowAddModal(true)}
            className="flex items-center gap-2 px-5 py-2.5 bg-gradient-to-r from-blue-500 to-purple-600 text-white rounded-xl font-medium hover:from-blue-600 hover:to-purple-700 transition-all duration-300 shadow-lg shadow-blue-500/25 hover:shadow-blue-500/40"
          >
            <Plus size={20} />
            新增 Issue
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="max-w-6xl mx-auto px-4 py-8">
        {loading ? (
          <div className="flex flex-col items-center justify-center py-20 text-zinc-500">
            <div className="w-12 h-12 border-3 border-zinc-700 border-t-blue-500 rounded-full animate-spin mb-4" />
            <p>加载中...</p>
          </div>
        ) : issues.length === 0 ? (
          <div className="text-center py-20">
            <div className="w-20 h-20 bg-zinc-800/50 rounded-2xl flex items-center justify-center mx-auto mb-5">
              <MessageSquare size={40} className="text-zinc-600" />
            </div>
            <p className="text-zinc-500 mb-2">暂无 Issue</p>
            <p className="text-sm text-zinc-600">点击上方按钮添加新问题</p>
          </div>
        ) : (
          <div className="grid gap-4">
            {issues.map((issue) => (
              <IssueItem
                key={issue.id}
                issue={issue}
                onClick={() => handleIssueClick(issue)}
              />
            ))}
          </div>
        )}
      </main>

      {/* Modals */}
      {showAddModal && (
        <AddIssueModal
          onClose={() => setShowAddModal(false)}
          onAdd={addIssues}
        />
      )}

      {selectedIssue && (
        <IssueDetail
          issue={selectedIssue}
          messages={issueMessages}
          onClose={() => setSelectedIssue(null)}
          onClosed={handleClosed}
          onRefresh={fetchIssueDetail}
        />
      )}
    </div>
  );
}

export default App;
