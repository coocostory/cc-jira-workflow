const express = require('express');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

// 模拟的 Issue 数据
const ISSUES = {
  'TOS-101': {
    key: 'TOS-101',
    title: '登录后首页加载失败',
    description: `用户反馈登录成功后，首页白屏，控制台报错。

问题描述：
1. 用户点击登录按钮
2. 登录成功跳转到首页
3. 首页完全空白，浏览器控制台显示错误

环境：
- 浏览器：Chrome 120
- 操作系统：Windows 11

日志附件：http://localhost:3002/logs/error-101.txt

优先级：High`,
    status: 'Open',
    created: '2025-03-20'
  },
  'TOS-102': {
    key: 'TOS-102',
    title: '支付回调处理异常',
    description: `支付成功后，订单状态未更新。

问题描述：
用户完成支付后，返回商户页面，订单仍显示"待支付"状态。经过多次测试，发现支付回调接口未正确处理。

日志附件：http://localhost:3002/logs/payment-102.zip

复现步骤：
1. 创建订单
2. 发起支付
3. 支付成功
4. 返回商户页，查看订单状态

优先级：Critical`,
    status: 'Open',
    created: '2025-03-21'
  },
  'TOS-103': {
    key: 'TOS-103',
    title: '搜索功能有时返回空结果',
    description: `搜索功能不稳定。

用户说搜索有时候没结果，有时候有。

日志：无

优先级：Normal`,
    status: 'Open',
    created: '2025-03-22'
  },
  'TOS-104': {
    key: 'TOS-104',
    title: '导出报表内存溢出',
    description: `导出大量数据时报内存溢出错误。

当导出超过10000条记录时，服务器返回 OutOfMemoryError。

日志附件：http://localhost:3002/logs/export-104.log

堆栈信息：
java.lang.OutOfMemoryError: Java heap space
    at com.example.ReportExporter.generate(ReportExporter.java:45)

优先级：High`,
    status: 'Open',
    created: '2025-03-22'
  },
  'TOS-105': {
    key: 'TOS-105',
    title: '定时任务未执行',
    description: `每日数据统计定时任务偶尔不执行。

日志附件：http://localhost:3002/logs/scheduler-105.log

日志显示任务被跳过，原因未知。

优先级：Medium`,
    status: 'Open',
    created: '2025-03-22'
  },
  'TOS-106': {
    key: 'TOS-106',
    title: '用户头像上传后显示破损',
    description: `用户上传头像后，头像图片显示为破损图标。

问题描述：
1. 用户进入个人设置页面
2. 上传 JPG 格式头像（2MB）
3. 上传成功提示
4. 刷新页面后，头像显示为破损图标

日志附件：http://localhost:3002/logs/avatar-106.log

浏览器控制台显示：GET /uploads/avatar_123.jpg 404

优先级：Medium`,
    status: 'Open',
    created: '2025-03-22'
  },
  'TOS-107': {
    key: 'TOS-107',
    title: 'API 请求超时',
    description: `商品详情页 API 接口频繁超时。

问题描述：
用户打开商品详情页时，页面加载时间过长（超过10秒）。

日志附件：http://localhost:3002/logs/product-api-107.log

后端日志显示数据库查询耗时过长。

优先级：High`,
    status: 'Open',
    created: '2025-03-22'
  },
  'TOS-108': {
    key: 'TOS-108',
    title: '订单金额计算错误',
    description: `订单总金额计算不准确。

复现步骤：
1. 添加商品A（价格99.99元）到购物车
2. 添加商品B（价格50.01元）到购物车
3. 结算时显示总额149.99元
4. 实际应该为150.00元

日志附件：http://localhost:3002/logs/order-calc-108.log

日志显示浮点数精度问题。

优先级：High`,
    status: 'Open',
    created: '2025-03-22'
  },
  'TOS-109': {
    key: 'TOS-109',
    title: '邮件发送失败',
    description: `用户注册后收不到验证邮件。

问题描述：
用户完成注册流程，系统提示"验证邮件已发送"，但用户邮箱收不到邮件。

日志附件：http://localhost:3002/logs/email-109.zip

日志包含 SMTP 通信记录。

优先级：Critical`,
    status: 'Open',
    created: '2025-03-22'
  },
  'TOS-110': {
    key: 'TOS-110',
    title: '并发请求导致数据重复',
    description: `快速点击提交按钮导致创建重复订单。

问题描述：
用户快速连续点击"提交订单"按钮，系统创建了多个相同订单。

日志附件：http://localhost:3002/logs/duplicate-order-110.log

日志显示同一用户在100ms内提交了3次请求。

优先级：High`,
    status: 'Open',
    created: '2025-03-22'
  },
  'TOS-111': {
    key: 'TOS-111',
    title: '搜索结果排序错误',
    description: `搜索结果按价格排序时顺序不正确。

问题描述：
用户选择"价格从低到高"排序，但结果显示的价格顺序是乱的。

日志附件：http://localhost:3002/logs/search-sort-111.log

日志显示排序字段类型为字符串，导致字典序排序。

优先级：Normal`,
    status: 'Open',
    created: '2025-03-22'
  },
  'TOS-112': {
    key: 'TOS-112',
    title: '缓存穿透导致数据库压力',
    description: `大量请求不存在的数据导致数据库压力骤增。

问题描述：
监控发现大量查询同一不存在的商品ID，每次都打到数据库。

日志附件：http://localhost:3002/logs/cache-112.log

日志显示商品ID=999999999的请求每秒1000次，全部未命中缓存。

优先级：High`,
    status: 'Open',
    created: '2025-03-22'
  }
};

// 获取 Issue 详情
app.get('/api/issue/:key', (req, res) => {
  const { key } = req.params;
  const issue = ISSUES[key];

  if (!issue) {
    return res.status(404).json({ error: 'Issue not found' });
  }

  // 返回纯文本格式
  const text = `Issue: ${issue.key}
Title: ${issue.title}
Status: ${issue.status}
Created: ${issue.created}

Description:
${issue.description}`;

  res.set('Content-Type', 'text/plain; charset=utf-8');
  res.send(text);
});

// 获取所有 Open Issue 列表（可选）
app.get('/api/issues', (req, res) => {
  const list = Object.values(ISSUES).map(i => ({
    key: i.key,
    title: i.title,
    status: i.status
  }));
  res.json(list);
});

const PORT = 3001;
app.listen(PORT, () => {
  console.log(`Mock JIRA API running on http://localhost:${PORT}`);
  console.log('Available issues:', Object.keys(ISSUES).join(', '));
});
