import { chromium } from 'playwright';

const url = 'https://www.olx.com.br/autos-e-pecas/carros-vans-e-utilitarios/estado-mg/belo-horizonte-e-regiao?ps=0&pe=10000&rs=0&re=2025';

const browser = await chromium.launch({
  headless: true,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-blink-features=AutomationControlled',
    '--disable-features=IsolateOrigins,site-per-process',
    '--window-size=1440,1200',
  ],
});

const context = await browser.newContext({
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  viewport: { width: 1440, height: 1200 },
  locale: 'pt-BR',
  timezoneId: 'America/Sao_Paulo',
});

const page = await context.newPage();
await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
await page.waitForTimeout(7000);

const result = await page.evaluate(() => {
  const adSelectors = [
    '[data-testid="ad-card"]',
    'article',
    'section.olx-adcard',
    'li[data-lurker-listitemid]',
    '[class*="ad-card"]',
    '[class*="listing-item"]',
    'a[href*="/d/"]',
    'a[href*="/anuncio/"]',
    'a[href*="/item/"]'
  ];

  const stats = {};
  for (const sel of adSelectors) {
    stats[sel] = document.querySelectorAll(sel).length;
  }

  const anchors = [...document.querySelectorAll('a[href]')]
    .map((a) => ({ href: a.href, text: (a.textContent || '').trim(), aria: a.getAttribute('aria-label') || '' }))
    .filter((x) => x.href.includes('olx.com.br') && !x.href.includes('#') && !x.href.includes('/conta.olx.com.br') && !x.href.includes('/chat.olx.com.br'));

  const unique = [];
  const seen = new Set();
  for (const item of anchors) {
    if (!seen.has(item.href)) {
      seen.add(item.href);
      unique.push(item);
    }
  }

  const sample = unique.filter((item) => /\/autos-e-pecas\//.test(item.href) || /\/d\//.test(item.href) || /\/anuncio\//.test(item.href) || /\/item\//.test(item.href)).slice(0, 80);

  return { stats, sample };
});

console.log(JSON.stringify(result, null, 2));
await browser.close();
