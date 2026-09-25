# Guia Completo: Cloudflare Pages + Cloudflare Tunnel

## Problema
O frontend em Cloudflare Pages não consegue acessar o backend (Express + Python) porque precisa saber para onde enviar as requisições de API.

## Solução
Use `VITE_API_BASE_URL` para configurar a URL do backend (via Cloudflare Tunnel).

---

## ⚡ Setup Rápido (5 minutos)

### Pré-requisitos
- ✅ Node.js 18+ instalado
- ✅ Python 3.12+ instalado
- ✅ `cloudflared` instalado ([download](https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/install-and-setup/installation/))
- ✅ `wrangler` instalado (`npm install -g wrangler`)

### Passo 1: Iniciar servidor local (Terminal 1)

```bash
npm run dev
```

Você verá:
```
VITE v6.3.5 ready in 1464 ms
➜  Local:   http://localhost:8080/
➜  Network: http://192.168.100.150:8080/
```

### Passo 2: Criar túnel Cloudflare (Terminal 2)

```bash
cloudflared tunnel --url http://localhost:8080
```

Você receberá uma URL pública como:
```
https://remained-opened-devon-strengthen.trycloudflare.com
```

**📌 Copie e guarde esta URL!**

### Passo 3: Build e Deploy (Terminal 3)

**Opção A: Usando o script PowerShell (Windows)**

```powershell
.\deploy_with_tunnel.ps1 -TunnelUrl "https://remained-opened-devon-strengthen.trycloudflare.com"
```

**Opção B: Usando o script Bash (macOS/Linux)**

```bash
chmod +x deploy_with_tunnel.sh
./deploy_with_tunnel.sh -u "https://remained-opened-devon-strengthen.trycloudflare.com"
```

**Opção C: Manual (qualquer SO)**

```powershell
# Windows PowerShell
$env:VITE_API_BASE_URL = "https://remained-opened-devon-strengthen.trycloudflare.com"
npm run build:client
wrangler pages deploy dist/spa --project-name melhorcarro-front
```

```bash
# macOS/Linux
export VITE_API_BASE_URL="https://remained-opened-devon-strengthen.trycloudflare.com"
npm run build:client
wrangler pages deploy dist/spa --project-name melhorcarro-front
```

---

## 📊 Como Funciona

```
┌─────────────────┐
│  seu navegador  │
└────────┬────────┘
         │
         ├──────────────────────────────┐
         │                              │
    HTML/CSS/JS                    API Requests
    (static)                      /api/scraping
         │                              │
         ▼                              ▼
┌──────────────────────┐    ┌─────────────────────────┐
│  Cloudflare Pages    │    │  Cloudflare Tunnel      │
│  (frontend)          │    │  (proxy)                │
│  7759d1a6...         │    │  remained-opened-...    │
└──────────────────────┘    └────────┬────────────────┘
                                     │
                                     ▼
                            ┌──────────────────┐
                            │  localhost:8080  │
                            │  Express + Python│
                            │  (seu servidor)  │
                            └──────────────────┘
```

### Fluxo de uma Requisição de Scraping

1. **Frontend clica em "Buscar Carros"**
   - Localizado em: `https://7759d1a6.melhorcarro-front.pages.dev`

2. **Frontend faz POST para `/api/scraping`**
   - Com `VITE_API_BASE_URL` definido, a URL completa é:
   - `https://remained-opened-devon-strengthen.trycloudflare.com/api/scraping`

3. **Cloudflare Tunnel recebe a requisição**
   - Encaminha para `http://localhost:8080/api/scraping`

4. **Express no seu servidor local processa**
   - Executa o Python scraper
   - Retorna dados dos carros

5. **Frontend recebe dados e exibe**
   - Lista de carros atualizada

---

## 🔧 Configuração Detalhada

### Variáveis de Ambiente

#### `VITE_API_BASE_URL`
Define a URL base para todas as chamadas de API do frontend.

| Ambiente | Valor | Uso |
|----------|-------|-----|
| **Desenvolvimento Local** | `` (vazio) | Usa `http://localhost:8080` |
| **Cloudflare Pages** | `https://remained-opened-devon-strengthen.trycloudflare.com` | Usa URL do túnel |

**Como definir:**

- **Windows (PowerShell)**
  ```powershell
  $env:VITE_API_BASE_URL = "https://..."
  npm run build:client
  ```

- **Windows (Command Prompt)**
  ```cmd
  set VITE_API_BASE_URL=https://...
  npm run build:client
  ```

- **macOS/Linux**
  ```bash
  export VITE_API_BASE_URL="https://..."
  npm run build:client
  ```

### Arquivos Afetados

- **`vite.config.ts`** - Carrega `VITE_API_BASE_URL` no build
- **`client/pages/Index.tsx`** - Usa variável para construir URLs de API
- **`.env.local`** - Arquivo local de configuração (dev)

---

## 🐛 Troubleshooting

### ❌ Erro: "Falha ao executar scraping"

**Causa:** Frontend não consegue alcançar o backend.

**Soluções:**
1. ✅ Verificar se servidor local está rodando: `npm run dev`
2. ✅ Verificar se túnel está ativo: `cloudflared tunnel --url http://localhost:8080`
3. ✅ Verificar se `VITE_API_BASE_URL` foi definido corretamente no build
4. ✅ Verificar console do navegador (F12) para ver a URL de API sendo chamada

### ❌ Erro: "Nenhum interpretador Python disponível"

**Causa:** Python não está instalado ou não está no PATH.

**Soluções:**
1. ✅ Instalar Python 3.12+: https://www.python.org/downloads/
2. ✅ Verificar instalação: `python --version`
3. ✅ Reiniciar terminal após instalar Python

### ❌ Erro no túnel: "Cannot determine default origin certificate path"

**Causa:** Aviso normal de túneis rápidos (sem autenticação Cloudflare).

**Solução:** Ignorar - o túnel continuará funcionando.

### ❌ Frontend mostra "Erro na conexão websocket"

**Causa:** WebSocket SSE streaming não está configurado corretamente.

**Soluções:**
1. ✅ Usar modo não-streaming (padrão, não precisa fazer nada)
2. ✅ Ou configure `CF_WORKER_PUBLISH_URL` se quiser WebSocket

---

## 📋 Checklist de Deployment

- [ ] **Servidor local rodando**
  ```bash
  npm run dev
  ```
  
- [ ] **Túnel Cloudflare ativo**
  ```bash
  cloudflared tunnel --url http://localhost:8080
  ```
  Copie a URL gerada (ex: `https://remained-opened-devon-strengthen.trycloudflare.com`)

- [ ] **Build com URL do túnel**
  ```powershell
  $env:VITE_API_BASE_URL = "https://remained-opened-devon-strengthen.trycloudflare.com"
  npm run build:client
  ```

- [ ] **Deploy no Cloudflare Pages**
  ```bash
  wrangler pages deploy dist/spa --project-name melhorcarro-front
  ```

- [ ] **Teste a aplicação**
  - Abra: `https://7759d1a6.melhorcarro-front.pages.dev` (sua URL)
  - Clique em "Buscar Carros"
  - Verifique se funciona

---

## 🚀 Próximas Melhorias

### 1. Automatizar com GitHub Actions
Deploy automático quando você fazer push.

### 2. Usar Named Tunnel
Substituir túnel temporário por uma URL fixa.

```bash
cloudflared tunnel create melhorcarro
cloudflared tunnel route dns melhorcarro melhorcarro.exemplo.com
```

### 3. Hospedar Backend Permanentemente
Em vez de usar seu PC local:
- Heroku
- Render.com
- DigitalOcean
- AWS Lightsail

---

## 📞 Suporte

Se algo não funcionar:

1. **Verificar logs do servidor**
   ```bash
   npm run dev
   # Procure por erros na saída
   ```

2. **Verificar console do navegador (F12)**
   - Network tab → POST /api/scraping
   - Ver URL completa e status da resposta

3. **Verificar se Python está funcionando**
   ```bash
   python server/scraper/car_scraper.py '{"cidade":"belo-horizonte"}'
   ```

---

## 📚 Referências

- [Cloudflare Tunnel Docs](https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/)
- [Cloudflare Pages Docs](https://developers.cloudflare.com/pages/)
- [Wrangler CLI Docs](https://developers.cloudflare.com/workers/wrangler/)
- [Vite Environment Variables](https://vitejs.dev/guide/env-and-mode)
