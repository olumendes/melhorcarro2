#!/bin/bash

# Color codes for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
CYAN='\033[0;36m'
NC='\033[0m' # No Color

# Help text
show_help() {
    cat << EOF
Usage: ./deploy_with_tunnel.sh [OPTIONS]

OPTIONS:
    -u, --url URL       Cloudflare Tunnel URL (required)
                        Example: https://remained-opened-devon-strengthen.trycloudflare.com
    -h, --help          Show this help message

EXAMPLE:
    ./deploy_with_tunnel.sh -u "https://remained-opened-devon-strengthen.trycloudflare.com"

EOF
}

# Parse arguments
TUNNEL_URL=""

while [[ $# -gt 0 ]]; do
    case $1 in
        -u|--url)
            TUNNEL_URL="$2"
            shift 2
            ;;
        -h|--help)
            show_help
            exit 0
            ;;
        *)
            echo -e "${RED}Unknown option: $1${NC}"
            show_help
            exit 1
            ;;
    esac
done

# Validate URL
if [ -z "$TUNNEL_URL" ]; then
    echo -e "${RED}Error: Tunnel URL is required${NC}"
    show_help
    exit 1
fi

if ! [[ "$TUNNEL_URL" =~ ^https?:// ]]; then
    echo -e "${RED}Error: Invalid URL format. Must start with http:// or https://${NC}"
    exit 1
fi

# Header
echo -e "${CYAN}🔗 Cloudflare Tunnel Setup for melhorcarro${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""

# Step 1: Build with tunnel URL
echo -e "${YELLOW}📦 Building frontend with API base URL: $TUNNEL_URL${NC}"
export VITE_API_BASE_URL="$TUNNEL_URL"
npm run build:client

if [ $? -ne 0 ]; then
    echo -e "${RED}Build failed!${NC}"
    exit 1
fi

echo -e "${GREEN}✅ Build complete!${NC}"
echo ""

# Step 2: Deploy to Cloudflare Pages
echo -e "${YELLOW}🚀 Deploying to Cloudflare Pages...${NC}"
wrangler pages deploy dist/spa --project-name melhorcarro-front

if [ $? -ne 0 ]; then
    echo -e "${RED}Deployment failed!${NC}"
    exit 1
fi

echo ""
echo -e "${GREEN}✅ Deployment complete!${NC}"
echo -e "${CYAN}━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━${NC}"
echo ""
echo -e "${CYAN}📝 Next steps:${NC}"
echo -e "${CYAN}1. Keep your tunnel running: cloudflared tunnel --url http://localhost:8080${NC}"
echo -e "${CYAN}2. Keep your dev server running: npm run dev${NC}"
echo -e "${CYAN}3. Visit your Cloudflare Pages URL to test${NC}"
echo ""
