import { chromium } from 'playwright';

const BASE_URL = 'http://127.0.0.1:4174';

async function testImageLoad() {
  const browser = await chromium.launch({
    headless: true,
    args: ['--disable-web-security'],
  });

  const context = await browser.newContext({
    viewport: { width: 375, height: 667 },
    deviceScaleFactor: 1,
  });

  const page = await context.newPage();

  const layoutShifts = [];

  await page.exposeFunction('logLayoutShift', (entry) => {
    layoutShifts.push({
      value: entry.value,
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
                  x: s.previousRect.x, y: s.previousRect.y,
                  width: s.previousRect.width, height: s.previousRect.height,
                } : null,
                currentRect: s.currentRect ? {
                  x: s.currentRect.x, y: s.currentRect.y,
                  width: s.currentRect.width, height: s.currentRect.height,
                } : null,
              };
            }) || [];
            window.logLayoutShift({
              value: entry.value,
              hadRecentInput: entry.hadRecentInput,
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
    await page.waitForTimeout(5000);
  } catch (e) {
    console.error(`Error: ${e.message}`);
  }

  // Get resource timing from Performance API
  const perfTimings = await page.evaluate(() => {
    const entries = performance.getEntriesByType('resource');
    return entries
      .filter(e => e.name.includes('hero-'))
      .map(e => ({
        name: e.name,
        startTime: e.startTime,
        responseEnd: e.responseEnd,
        duration: e.duration,
        transferSize: e.transferSize,
      }));
  });

  console.log('Resource timings (hero images):');
  perfTimings.forEach(t => {
    console.log(`  ${t.name.split('/').pop()}: start=${t.startTime.toFixed(0)}ms, end=${t.responseEnd.toFixed(0)}ms, duration=${t.duration.toFixed(0)}ms`);
  });

  console.log('\nLayout shifts:');
  layoutShifts.forEach((s, idx) => {
    console.log(`  Shift ${idx + 1}: value=${s.value.toFixed(6)}, startTime=${s.startTime.toFixed(0)}ms`);
    s.sources.forEach(src => {
      if (src.previousRect && src.currentRect) {
        console.log(`    ${src.node}: prev=${JSON.stringify(src.previousRect)} -> curr=${JSON.stringify(src.currentRect)}`);
      }
    });
  });

  await browser.close();
}

testImageLoad().catch(console.error);