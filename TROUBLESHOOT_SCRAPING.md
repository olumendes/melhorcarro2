# ⚠️ Scraping Não Está Funcionando - O Que Fazer

## Passo 1: Testar Conexão com o Servidor

Abra PowerShell e rode:

```powershell
.\test_scraping.ps1 -TunnelUrl "http://localhost:8080"
```

**Se funcionar localmente mas não funciona em produção:** problema é o Cloudflare Tunnel ou URL do frontend.

**Se não funciona nem localmente:** problema é no servidor Express ou Python.

---

## Passo 2: Verificar Logs do Servidor

Seu terminal onde rodou `npm run dev` deve mostrar:

```
[SCRAPING] Requisição recebida
[SCRAPING] Método: POST
[SCRAPING] Filtros recebidos: { ... }
```

Se NÃO está vendo isso, a requisição não está chegando no servidor.

**Verificar:**
- Frontend está usando a URL correta do servidor
- CORS está configurado (que agora está)
- Cloudflare Tunnel está ativo

---

## Passo 3: Verificar Console do Navegador (F12)

Abra o DevTools do navegador (pressione F12) e vá para a **Network** tab:

1. Clique em "Buscar Carros"
2. Procure por um request POST para `/api/scraping`
3. Clique nele e verifique:

### ❌ Erro de CORS

```
Access to XMLHttpRequest at 'https://...' from origin 'https://...' 
has been blocked by CORS policy
```

**Solução:** CORS já está configurado em `server/index.ts`. Se ainda erro, verifique:
- Servidor foi reiniciado após mudança? (`npm run dev`)
- URL do servidor está correta?

### ❌ Erro 404

```
POST /api/scraping 404 Not Found
```

**Solução:** 
- Verificar se `/api/scraping` route existe em `server/index.ts`
- Reiniciar servidor: `npm run dev`

### ❌ Erro 503 ou Python unavailable

```json
{
  "success": false,
  "error": "PythonUnavailable",
  "message": "Scraping indisponível: ambiente sem interpretador Python configurado."
}
```

**Solução:**
- Python não está instalado
- Instalar: https://www.python.org/downloads/ (versão 3.12+)
- Verificar: `python --version`
- Reiniciar servidor: `npm run dev`

### ❌ Erro 500 com mensagem de erro

Ver a mensagem de erro no response:

**Exemplo:** `ENOENT: no such file or directory, open 'server/scraper/car_scraper.py'`

- Arquivo `car_scraper.py` não existe ou está no caminho errado
- Deve estar em: `server/scraper/car_scraper.py`

---

## Passo 4: Testar via Cloudflare Tunnel Manualmente

Se tudo funciona localmente, teste via túnel:

```powershell
# Primeiro, copie a URL do seu túnel (da mensagem do cloudflared)
# Exemplo: https://remained-opened-devon-strengthen.trycloudflare.com

.\test_scraping.ps1 -TunnelUrl "https://remained-opened-devon-strengthen.trycloudflare.com"
```

**Se funciona:** o problema é na sua URL do frontend em Cloudflare Pages.
**Se não funciona:** o problema é na configuração do Cloudflare Tunnel.

---

## Passo 5: Verificar URL do API no Frontend

O frontend precisa saber onde está o backend.

**Localmente:**
- URL automática (nenhuma configuração necessária)

**Cloudflare Pages:**
- Variável de ambiente `VITE_API_BASE_URL` deve estar definida no build
- Deve apontar para URL do Cloudflare Tunnel

**Verificar no navegador (F12 → Console):**

```javascript
// Cole no console do navegador:
import.meta.env.VITE_API_BASE_URL
```

Deve retornar a URL do seu túnel (ou vazio se local).

---

## Problemas Específicos

### "Falha ao executar scraping" sem mais detalhes

1. Abrir F12 → Network
2. Procurar POST /api/scraping
3. Clicar na resposta (Response tab)
4. Ver qual é o erro específico

### Resposta vazia ou timeout

Scraper está demorando muito:
- Websites estão lentos
- Muitos filtros fazem busca mais lenta
- Normal levar 30-60 segundos para scraping completo

**Aumentar timeout** se necessário no código do frontend.

### "Nenhum resultado encontrado"

1. Verificar se os filtros estão muito restritos
2. Tentar com filtros vazios
3. Usar dados de fallback (arquivo `anuncios_carros.xlsx`)

---

## Checklist Final

- [ ] `npm run dev` rodando (servidor local)
- [ ] `cloudflared tunnel --url http://localhost:8080` rodando (túnel ativo)
- [ ] Python 3.12+ instalado (`python --version`)
- [ ] Arquivo `server/scraper/car_scraper.py` existe
- [ ] `server/index.ts` tem CORS configurado
- [ ] `client/pages/Index.tsx` tem `preferWorker = false` (desativado worker mode)
- [ ] `VITE_API_BASE_URL` definido corretamente no build
- [ ] F12 Console não mostra erros de CORS

---

## Documentação Completa

Para informações mais detalhadas, ver:
- `TUNNEL_DEPLOYMENT_GUIDE.md` - Guia completo de setup
- `DEBUG_TUNNEL.md` - Debug avançado
- `CLOUDFLARE_TUNNEL_SETUP.md` - Setup básico
