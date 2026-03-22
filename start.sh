#!/bin/bash

echo "Starting CC System..."

cd "$(dirname "$0")"

# 颜色输出
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# 检查端口是否被占用
check_port() {
    local port=$1
    local pids=$(lsof -ti:$port 2>/dev/null)
    if [ -n "$pids" ]; then
        return 1  # 端口被占用
    fi
    return 0  # 端口空闲
}

# 等待端口释放
wait_for_port() {
    local port=$1
    local max_wait=$2  # 最大等待秒数

    for i in $(seq 1 $max_wait); do
        if check_port $port; then
            return 0
        fi
        sleep 1
    done
    return 1
}

# 清理旧进程（如果端口被占用）
cleanup_port() {
    local port=$1
    local service_name=$2

    if ! check_port $port; then
        echo -e "${YELLOW}⚠ Port $port is already in use${NC}"
        echo -e "${YELLOW}  Attempting to stop old process...${NC}"

        local pids=$(lsof -ti:$port 2>/dev/null)
        for pid in $pids; do
            kill $pid 2>/dev/null
        done

        # 等待端口释放
        if wait_for_port $port 3; then
            echo -e "${GREEN}✓ Port $port freed${NC}"
        else
            # 强制终止
            pids=$(lsof -ti:$port 2>/dev/null)
            if [ -n "$pids" ]; then
                kill -9 $pids 2>/dev/null
                sleep 0.5
            fi
            if check_port $port; then
                echo -e "${GREEN}✓ Port $port freed (force)${NC}"
            else
                echo -e "${RED}✗ Failed to free port $port${NC}"
                return 1
            fi
        fi
    fi
    return 0
}

# 清理所有端口
echo "Checking ports..."
cleanup_port 3000 "Backend Server" || exit 1
cleanup_port 3001 "Mock JIRA API" || exit 1
cleanup_port 3002 "File Server" || exit 1

echo ""
echo "Starting services..."

# 启动模拟 JIRA API
echo -e "${BLUE}Starting Mock JIRA API (port 3001)...${NC}"
node api/index.js > logs/api.log 2>&1 &
API_PID=$!
echo "  PID: $API_PID"
echo $API_PID > .api.pid

sleep 1

# 启动文件服务器
echo -e "${BLUE}Starting File Server (port 3002)...${NC}"
node file-server/index.js > logs/file-server.log 2>&1 &
FILE_PID=$!
echo "  PID: $FILE_PID"
echo $FILE_PID > .file.pid

sleep 1

# 启动后端服务
echo -e "${BLUE}Starting Backend Server (port 3000)...${NC}"
node server/index.js > logs/server.log 2>&1 &
SERVER_PID=$!
echo "  PID: $SERVER_PID"
echo $SERVER_PID > .server.pid

# 等待服务启动
sleep 2

# 验证服务是否启动成功
echo ""
echo "Verifying services..."

all_ok=true

# check_port 返回 0 = 端口空闲, 1 = 端口被占用
# 服务启动成功 = 端口被占用
if ! check_port 3001; then
    echo -e "${GREEN}✓${NC} Mock JIRA API running on port 3001"
else
    echo -e "${RED}✗${NC} Mock JIRA API failed to start"
    all_ok=false
fi

if ! check_port 3002; then
    echo -e "${GREEN}✓${NC} File Server running on port 3002"
else
    echo -e "${RED}✗${NC} File Server failed to start"
    all_ok=false
fi

if ! check_port 3000; then
    echo -e "${GREEN}✓${NC} Backend Server running on port 3000"
else
    echo -e "${RED}✗${NC} Backend Server failed to start"
    all_ok=false
fi

echo ""
if [ "$all_ok" = true ]; then
    echo -e "${GREEN}=========================================="
    echo "  CC System Started Successfully!"
    echo "==========================================${NC}"
    echo ""
    echo "  Mock JIRA API:  http://localhost:3001"
    echo "  File Server:    http://localhost:3002"
    echo "  Backend API:    http://localhost:3000"
    echo ""
    echo "  Available issues:"
    echo "    TOS-101, TOS-102, TOS-103, TOS-104, TOS-105,"
    echo "    TOS-106, TOS-107, TOS-108, TOS-109, TOS-110,"
    echo "    TOS-111, TOS-112"
    echo ""
    echo -e "${BLUE}  To start web UI, run:${NC}"
    echo "    cd web && npm run dev"
    echo ""
    echo -e "${BLUE}  To stop all services, run:${NC}"
    echo "    ./stop.sh"
    echo -e "${GREEN}==========================================${NC}"
else
    echo -e "${RED}=========================================="
    echo "  Some services failed to start!"
    echo "  Check logs in the logs/ directory"
    echo "==========================================${NC}"
    exit 1
fi
