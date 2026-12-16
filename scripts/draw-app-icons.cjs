// Draws the Home Screen / install icons from web/images/logo.svg.
// Run once after changing the logo: node scripts/draw-app-icons.cjs (needs Playwright).
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const logo = fs.readFileSync(path.join(root, 'web/images/logo.svg'), 'utf8');
const out = path.join(root, 'web/images/app');

// [file, size in px, logo share of the side]: maskable icons keep the logo in the middle 80% circle
const icons = [
    ['icon-192.png', 192, 0.82],
    ['icon-512.png', 512, 0.82],
    ['icon-maskable-512.png', 512, 0.62],
    ['apple-touch-icon.png', 180, 0.78],
];

(async () => {
    fs.mkdirSync(out, { recursive: true });
    const browser = await chromium.launch();
    const page = await browser.newPage({ deviceScaleFactor: 1 });
    for (const [file, size, share] of icons) {
        await page.setViewportSize({ width: size, height: size });
        const box = Math.round(size * share);
        await page.setContent(`<html><body style="margin:0;background:#000;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center">
            <div style="width:${box}px;height:${box}px">${logo.replace(/<\?xml[^>]*>/, '').replace(/width="300px" height="300px"/, 'width="100%" height="100%"')}</div></body></html>`);
        await page.screenshot({ path: path.join(out, file), omitBackground: false });
        console.log('drew', file);
    }
    await browser.close();
})();
