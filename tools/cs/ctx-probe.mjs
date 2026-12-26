import puppeteer from 'puppeteer-core';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const b = await puppeteer.launch({ executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe', headless: 'new', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.goto('http://132.243.125.175:30000/join', { waitUntil: 'domcontentloaded', timeout: 60000 });
console.log(JSON.stringify(await p.evaluate(() => ({ proto: location.protocol, host: location.host, secure: window.isSecureContext, subtle: typeof crypto.subtle, rand: typeof crypto.getRandomValues, ua: navigator.userAgent }))));
await b.close();
