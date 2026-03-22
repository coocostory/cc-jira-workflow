#!/bin/bash

echo "Stopping CC System..."

cd "$(dirname "$0")"

# 颜色输出
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

# 按端口停止进程的函数
kill_by_port() {
    local port=$1
    local service_name=$2

    # 查找占用端口的进程 PID
    local pids=$(lsof -ti:$port 2>/dev/null)

    if [ -z "$pids" ]; then
        echo -e "${GREEN}✓${NC} $service_name (port $port) - not running"
        return 0
    fi

    echo -e "${YELLOW}Stopping $service_name (port $port)...${NC}"

    # 尝试优雅终止
    for pid in $pids; do
        kill $pid 2>/dev/null
    done

    # 等待最多 3 秒
    for i in {1..6}; do
        sleep 0.5
        local remaining=$(lsof -ti:$port 2>/dev/null)
        if [ -z "$remaining" ]; then
            echo -e "${GREEN}✓${NC} $service_name stopped gracefully"
            return 0
        fi
    done

    # 强制终止
    local remaining=$(lsof -ti:$port 2>/dev/null)
    if [ -n "$remaining" ]; then
        echo -e "${RED}Force killing $service_name...${NC}"
        kill -9 $remaining 2>/dev/null
        sleep 0.5
    fi

    # 最终检查
    local final_check=$(lsof -ti:$port 2>/dev/null)
    if [ -z "$final_check" ]; then
        echo -e "${GREEN}✓${NC} $service_name stopped"
    else
        echo -e "${RED}✗${NC} Failed to stop $service_name (port $port still in use)"
        return 1
    fi
}

# 停止三个服务
kill_by_port 3001 "Mock JIRA API"
kill_by_port 3002 "File Server"
kill_by_port 3000 "Backend Server"

# 清理 PID 文件
rm -f .api.pid .file.pid .server.pid

echo ""
echo -e "${GREEN}=========================================="
echo "  All services stopped"
echo "==========================================${NC}"
