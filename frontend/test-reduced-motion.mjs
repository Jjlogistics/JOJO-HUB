import { chromium } from 'playwright';

const BASE_URL = 'http://127.0.0.1:4174';

async function testReducedMotion() {
  const browser = await chromium.launch({
    headless: true,
    args: ['--disable-web-security', '--disable-features=IsolateOrigins,site-per-process'],
  });

  const context = await browser.newContext({
    viewport: { width: 375, height: 667 },
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  });

  const page = await context.newPage();

  const layoutShifts = [];

  await page.exposeFunction('logLayoutShift', (entry) => {
    layoutShifts.push({
      value: entry.value,
      hadRecentInput: entry.hadRecentInput,
      sources: entry.sources?.map(s => ({
        node: s.node,
        previousRect: s.previousRect,
        currentRect: s.currentRect,
      })) || [],
      startTime: entry.startTime,
    });
  });

  await page.addInitScript(() => {
    if ('PerformanceObserver' in window) {
      const observer = new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          if (entry.entryType === 'layout-shift' && !entry.hadRecentInput) {
            const sources = entry.sources?.map(s => {
              let nodeInfo = 'unknown';
              if (s.node) {
                const el = s.node;
                nodeInfo = el.tagName.toLowerCase();
                if (el.id) nodeInfo += '#' + el.id;
                if (el.className) nodeInfo += '.' + el.className.split(' ').join('.');
              }
              return {
                node: nodeInfo,
                previousRect: s.previousRect ? {
                  x: s.previousRect.x,
                  y: s.previousRect.y,
                  width: s.previousRect.width,
                  height: s.previousRect.height,
                } : null,
                currentRect: s.currentRect ? {
                  x: s.currentRect.x,
                  y: s.currentRect.y,
                  width: s.currentRect.width,
                  height: s.currentRect.height,
                } : null,
              };
            }) || [];
            window.logLayoutShift({
              value: entry.value,
              hadRecentInput: entry.hadRecentInput,
              lastInputTime: entry.lastInputTime,
              sources,
              startTime: entry.startTime,
            });
          }
        }
      });
      observer.observe({ type: 'layout-shift', buffered: true });
    }
  });

  try {
    await page.goto(BASE_URL, { waitUntil: 'networkidle', timeout: 30000 });
    await page.waitForTimeout(10000);
  } catch (e) {
    console.error(`Error: ${e.message}`);
  }

  await browser.close();

  console.log(`Reduced motion test (375x667):`);
  console.log(`  Shifts: ${layoutShifts.length}`);
  console.log(`  Total CLS: ${layoutShifts.reduce((sum, s) => sum + s.value, 0).toFixed(6)}`);
  layoutShifts.forEach((s, idx) => {
    console.log(`  Shift ${idx + 1}: value=${s.value.toFixed(6)}, sources=${s.sources.map(src => src.node).join(', ')}`);
    s.sources.forEach(src => {
      if (src.previousRect && src.currentRect) {
        console.log(`    ${src.node}: prev=${JSON.stringify(src.previousRect)} -> curr=${JSON.stringify(src.currentRect)}`);
      }
    });
  });
}

testReducedMotion().catch(console.error);