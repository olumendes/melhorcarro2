import { chromium } from 'playwright';

const url = 'https://www.olx.com.br/autos-e-pecas/carros-vans-e-utilitarios/estado-mg/belo-horizonte-e-regiao?ps=0&pe=10000&rs=0&re=2025';

const browser = await chromium.launch({
  headless: false,
  args: [
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--disable-blink-features=AutomationControlled',
    '--disable-features=IsolateOrigins,site-per-process',
    '--window-size=1440,1200',
    '--lang=pt-BR,pt;q=0.9',
  ],
});

const context = await browser.newContext({
  userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  viewport: { width: 1440, height: 1200 },
  locale: 'pt-BR',
  timezoneId: 'America/Sao_Paulo',
  ignoreHTTPSErrors: true,
});

const page = await context.newPage();

page.on('console', (msg) => console.log('[BROWSER_CONSOLE]', msg.type(), msg.text()));
page.on('pageerror', (err) => console.log('[PAGE_ERROR]', err.message));

console.log('Acessando página de listagem:', url);
const response = await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
console.log('Status da lista:', response && response.status());
console.log('URL da lista:', page.url());
console.log('Título da lista:', await page.title());

await page.waitForTimeout(4000);

for (let attempt = 1; attempt <= 3; attempt++) {
  await page.mouse.wheel(0, 1600);
  await page.waitForTimeout(2000);
}

const links = await page.evaluate(() => {
  const seen = new Set();
  const selectors = [
    'section.olx-adcard a.olx-adcard__link',
    'section.olx-adcard a[href]',
    'a[data-testid="adcard-link"]',
  ];

  const anchors = [];
  for (const selector of selectors) {
    for (const el of document.querySelectorAll(selector)) {
      const href = el.href;
      if (!href) continue;
      if (!href.includes('olx.com.br')) continue;
      if (seen.has(href)) continue;
      seen.add(href);
      anchors.push(href);
    }
  }

  return anchors.slice(0, 25);
});

console.log('Links de detalhe encontrados:', links.length);
console.log('Primeiros links:', links.slice(0, 5));

if (links.length < 5) {
  console.log('ERRO: menos de 5 links de detalhe encontrados na página de resultados.');
  await page.screenshot({ path: 'olx-playwright-check.png', fullPage: true });
  await browser.close();
  process.exit(1);
}

async function openDetailPage(detailUrl) {
  const detailBrowser = await chromium.launch({
    headless: false,
    args: [
      '--no-sandbox',
      '--disable-dev-shm-usage',
      '--disable-blink-features=AutomationControlled',
      '--disable-features=IsolateOrigins,site-per-process',
      '--window-size=1440,1200',
      '--lang=pt-BR,pt;q=0.9',
    ],
  });

  const detailContext = await detailBrowser.newContext({
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
    viewport: { width: 1440, height: 1200 },
    locale: 'pt-BR',
    timezoneId: 'America/Sao_Paulo',
    ignoreHTTPSErrors: true,
  });

  const detailPage = await detailContext.newPage();
  try {
    console.log(`Abrindo detalhe: ${detailUrl}`);
    const detailResponse = await detailPage.goto(detailUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await detailPage.waitForTimeout(3000);
    const title = await detailPage.title();
    const finalUrl = detailPage.url();
    const bodyText = await detailPage.locator('body').innerText();
    console.log(`Detalhe -> status:`, detailResponse && detailResponse.status());
    console.log(`Detalhe -> URL:`, finalUrl);
    console.log(`Detalhe -> título:`, title);
    console.log(`Detalhe -> texto inicial:`, JSON.stringify((bodyText || '').slice(0, 200)));
    return true;
  } catch (error) {
    console.log(`Falha ao abrir detalhe:`, error.message);
    return false;
  } finally {
    await detailPage.close();
    await detailContext.close();
    await detailBrowser.close();
  }
}

let openedCount = 0;
for (let i = 0; i < links.length && openedCount < 5; i++) {
  const detailUrl = links[i];
  const ok = await openDetailPage(detailUrl);
  if (ok) {
    openedCount += 1;
    console.log(`Detalhes abertos com sucesso: ${openedCount}/5`);
  }
}

console.log('Total de detalhes abertos com sucesso:', openedCount);
if (openedCount < 5) {
  console.log('ERRO: não foi possível abrir 5 páginas de detalhe válidas.');
  await page.screenshot({ path: 'olx-playwright-check.png', fullPage: true });
  await browser.close();
  process.exit(1);
}

await page.screenshot({ path: 'olx-playwright-check.png', fullPage: true });
console.log('Screenshot salvo em olx-playwright-check.png');
await browser.close();
