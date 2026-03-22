const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
app.use(cors());

const LOGS_DIR = path.join(__dirname, '../logs');

// 静态文件服务 - 提供日志文件下载
app.use('/logs', express.static(LOGS_DIR, {
  setHeaders: (res, filepath) => {
    // 根据文件扩展名设置 Content-Type
    if (filepath.endsWith('.txt') || filepath.endsWith('.log')) {
      res.set('Content-Type', 'text/plain; charset=utf-8');
    } else if (filepath.endsWith('.zip')) {
      res.set('Content-Type', 'application/zip');
    }
  }
}));

// 列出所有日志文件（调试用）
app.get('/api/logs', (req, res) => {
  const fs = require('fs');
  const files = fs.readdirSync(LOGS_DIR);
  res.json({ files });
});

const PORT = 3002;
app.listen(PORT, () => {
  console.log(`File Server running on http://localhost:${PORT}`);
  console.log(`Logs directory: ${LOGS_DIR}`);
});
