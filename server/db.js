const sqlite3 = require('sqlite3').verbose();
const path = require('path');

const DB_PATH = path.join(__dirname, '../db.sqlite');
const db = new sqlite3.Database(DB_PATH);

// 获取本地时间字符串
function getLocalDateTime() {
  return new Date().toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).replace(/\//g, '-');
}

// 初始化数据库
db.serialize(() => {
  // Issues 表
  db.run(`
    CREATE TABLE IF NOT EXISTS issues (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      key TEXT UNIQUE NOT NULL,
      description TEXT NOT NULL,
      status TEXT NOT NULL,
      assignee TEXT NOT NULL,
      analysis_round INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `);

  // Messages 表（聊天记录）
  db.run(`
    CREATE TABLE IF NOT EXISTS messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      issue_id INTEGER NOT NULL,
      sender TEXT NOT NULL,
      content TEXT NOT NULL,
      type TEXT DEFAULT 'chat',
      round INTEGER DEFAULT 1,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (issue_id) REFERENCES issues(id)
    )
  `);

  // 添加 round 字段（如果不存在）
  db.run(`ALTER TABLE messages ADD COLUMN round INTEGER DEFAULT 1`, () => {});
  db.run(`ALTER TABLE issues ADD COLUMN analysis_round INTEGER DEFAULT 1`, () => {});

  // Escalations 表（升级计数）
  db.run(`
    CREATE TABLE IF NOT EXISTS escalations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      issue_id INTEGER NOT NULL UNIQUE,
      count INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (issue_id) REFERENCES issues(id)
    )
  `);

  // Agent Logs 表（Agent 执行日志）
  db.run(`
    CREATE TABLE IF NOT EXISTS agent_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      issue_id INTEGER NOT NULL,
      agent_type TEXT NOT NULL,
      round INTEGER DEFAULT 1,
      log_data TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (issue_id) REFERENCES issues(id)
    )
  `);
});

// === Issues 操作 ===
function getAllIssues() {
  return new Promise((resolve, reject) => {
    db.all(`
      SELECT id, key, substr(description, 1, 100) as title,
             status, assignee, created_at, updated_at
      FROM issues
      ORDER BY created_at DESC
    `, (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
}

function getIssue(id) {
  return new Promise((resolve, reject) => {
    db.get('SELECT * FROM issues WHERE id = ?', [id], (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function getIssueByKey(key) {
  return new Promise((resolve, reject) => {
    db.get('SELECT * FROM issues WHERE key = ?', [key], (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
}

function createIssue(key, description, status, assignee) {
  return new Promise((resolve, reject) => {
    const now = getLocalDateTime();
    db.run(
      'INSERT INTO issues (key, description, status, assignee, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      [key, description, status, assignee, now, now],
      function(err) {
        if (err) reject(err);
        else resolve(this.lastID);
      }
    );
  });
}

function updateIssueStatus(id, status) {
  return new Promise((resolve, reject) => {
    const now = getLocalDateTime();
    db.run(
      'UPDATE issues SET status = ?, updated_at = ? WHERE id = ?',
      [status, now, id],
      function(err) {
        if (err) reject(err);
        else resolve(this.changes > 0);
      }
    );
  });
}

function updateIssueAssignee(id, assignee) {
  return new Promise((resolve, reject) => {
    const now = getLocalDateTime();
    db.run(
      'UPDATE issues SET assignee = ?, updated_at = ? WHERE id = ?',
      [assignee, now, id],
      function(err) {
        if (err) reject(err);
        else resolve(this.changes > 0);
      }
    );
  });
}

// === Messages 操作 ===
function getMessages(issueId) {
  return new Promise((resolve, reject) => {
    db.all(
      'SELECT * FROM messages WHERE issue_id = ? ORDER BY created_at ASC',
      [issueId],
      (err, rows) => {
        if (err) reject(err);
        else resolve(rows);
      }
    );
  });
}

function addMessage(issueId, sender, content, type = 'chat', round = null) {
  const now = getLocalDateTime();
  return new Promise((resolve, reject) => {
    // 如果没有指定 round，使用 issue 的当前 round
    if (round === null) {
      db.get('SELECT analysis_round FROM issues WHERE id = ?', [issueId], (err, row) => {
        if (err) reject(err);
        else {
          const actualRound = row ? row.analysis_round : 1;
          insertMessage(issueId, sender, content, type, actualRound, now, resolve, reject);
        }
      });
    } else {
      insertMessage(issueId, sender, content, type, round, now, resolve, reject);
    }
  });
}

function insertMessage(issueId, sender, content, type, round, now, resolve, reject) {
  db.run(
    'INSERT INTO messages (issue_id, sender, content, type, round, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    [issueId, sender, content, type, round, now],
    function(err) {
      if (err) reject(err);
      else resolve({ id: this.lastID, issueId, sender, content, type, round });
    }
  );
}

function incrementAnalysisRound(issueId) {
  return new Promise((resolve, reject) => {
    db.run(
      'UPDATE issues SET analysis_round = analysis_round + 1, status = ?, assignee = ?, updated_at = ? WHERE id = ?',
      ['Open', 'dev', getLocalDateTime(), issueId],
      function(err) {
        if (err) reject(err);
        else resolve(this.changes);
      }
    );
  });
}

function getAnalysisRound(issueId) {
  return new Promise((resolve, reject) => {
    db.get('SELECT analysis_round FROM issues WHERE id = ?', [issueId], (err, row) => {
      if (err) reject(err);
      else resolve(row ? row.analysis_round : 1);
    });
  });
}

// === Escalations 操作 ===
function getEscalationCount(issueId) {
  return new Promise((resolve, reject) => {
    db.get('SELECT count FROM escalations WHERE issue_id = ?', [issueId], (err, row) => {
      if (err) reject(err);
      else resolve(row ? row.count : 0);
    });
  });
}

function incrementEscalation(issueId) {
  return new Promise((resolve, reject) => {
    db.run(`
      INSERT INTO escalations (issue_id, count)
      VALUES (?, 1)
      ON CONFLICT(issue_id) DO UPDATE SET count = count + 1
    `, [issueId], function(err) {
      if (err) reject(err);
      else resolve(this.lastID);
    });
  });
}

// === Agent Logs 操作 ===
function saveAgentLog(issueId, agentType, round, logData) {
  const now = getLocalDateTime();
  return new Promise((resolve, reject) => {
    db.run(
      `INSERT INTO agent_logs (issue_id, agent_type, round, log_data, created_at)
       VALUES (?, ?, ?, ?, ?)`,
      [issueId, agentType, round, JSON.stringify(logData), now],
      function(err) {
        if (err) reject(err);
        else resolve(this.lastID);
      }
    );
  });
}

function getAgentLogs(issueId, agentType) {
  return new Promise((resolve, reject) => {
    db.all(
      `SELECT id, agent_type, round, log_data, created_at
       FROM agent_logs
       WHERE issue_id = ? AND agent_type = ?
       ORDER BY created_at ASC`,
      [issueId, agentType],
      (err, rows) => {
        if (err) reject(err);
        else resolve(rows.map(row => ({
          ...row,
          log_data: JSON.parse(row.log_data)
        })));
      }
    );
  });
}

function getAgentLogByRound(issueId, agentType, round) {
  return new Promise((resolve, reject) => {
    db.get(
      `SELECT id, agent_type, round, log_data, created_at
       FROM agent_logs
       WHERE issue_id = ? AND agent_type = ? AND round = ?`,
      [issueId, agentType, round],
      (err, row) => {
        if (err) reject(err);
        else resolve(row ? { ...row, log_data: JSON.parse(row.log_data) } : null);
      }
    );
  });
}

module.exports = {
  getAllIssues,
  getIssue,
  getIssueByKey,
  createIssue,
  updateIssueStatus,
  updateIssueAssignee,
  getMessages,
  addMessage,
  getEscalationCount,
  incrementEscalation,
  incrementAnalysisRound,
  getAnalysisRound,
  saveAgentLog,
  getAgentLogs,
  getAgentLogByRound,
  _db: db // 用于直接访问（需要时）
};
