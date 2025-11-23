#!/bin/bash

echo "╔══════════════════════════════════════════════════════════════╗"
echo "║     FARCASTER BOT - BAŞLATMA SCRIPTI (Ana + Test)           ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo ""

# Renkleri ayarla
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${BLUE}📋 Ortam dosyası kopyalanıyor...${NC}"
cp .env.local .env 2>/dev/null

echo ""
echo -e "${BLUE}🚀 Sunucular başlatılıyor...${NC}"
echo ""

# Ana server (port 3000) - arka planda
echo -e "${GREEN}✅ Ana server başlatıldı (port 3000)${NC}"
PORT=3000 npm start > /tmp/server-3000.log 2>&1 &
SERVER_PID=$!
echo "   PID: $SERVER_PID"

sleep 3

# Test server (port 3001) - arka planda
echo -e "${GREEN}✅ Test server başlatıldı (port 3001)${NC}"
npm run test:local > /tmp/server-3001.log 2>&1 &
TEST_PID=$!
echo "   PID: $TEST_PID"

echo ""
echo "╔══════════════════════════════════════════════════════════════╗"
echo "║              SUNUCULAR BAŞLATILDI ✅                        ║"
echo "╚══════════════════════════════════════════════════════════════╝"
echo ""
echo -e "${GREEN}📍 Ana Server:    http://localhost:3000${NC}"
echo -e "${GREEN}📍 Test Server:   http://localhost:3002${NC}"
echo ""
echo -e "${YELLOW}Loglar:${NC}"
echo "  Ana server:  tail -f /tmp/server-3000.log"
echo "  Test server: tail -f /tmp/server-3001.log"
echo ""
echo -e "${YELLOW}Kapatmak için:${NC}"
echo "  kill $SERVER_PID  (Ana server)"
echo "  kill $TEST_PID    (Test server)"
echo ""
echo "  veya: pkill -f 'npm start' && pkill -f 'npm run test:local'"
echo ""

# Ctrl+C ile temiz kapatma
trap "kill $SERVER_PID $TEST_PID 2>/dev/null; echo 'Sunucular kapatıldı.'; exit" INT

# Wait for servers to finish
wait
