// Read-only probe of the remote Foundry setup page: worlds, systems, modules visible without admin login.
import puppeteer from 'puppeteer-core';
const browser = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const page = await browser.newPage(); await page.setViewport({ width: 1500, height: 950 });
await page.goto('http://132.243.125.175:30000/setup', { waitUntil: 'networkidle2', timeout: 120000 });
await new Promise(r => setTimeout(r, 4000));
const out = await page.evaluate(() => {
  const cards = [...document.querySelectorAll('[data-package-id]')].map(e => ({
    tag: e.tagName, cls: e.className, id: e.dataset.packageId, pkg: e.dataset.packageType,
    text: e.innerText.replace(/\s+/g, ' ').slice(0, 300),
    buttons: [...e.querySelectorAll('button,a')].map(b => ({ cls: b.className, text: b.innerText.trim().slice(0, 40), act: b.dataset.action, href: b.getAttribute('href') })),
  }));
  return { title: document.title, cards, setup: typeof Setup, globals: Object.keys(window).filter(k => /setup|world/i.test(k)).slice(0, 30) };
});
console.log(JSON.stringify(out, null, 1).slice(0, 9000));
await browser.close();
