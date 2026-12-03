import { chromium } from 'playwright';
import fs from 'fs';

const VIEWPORTS = [
  { width: 320, height: 667, name: '320x667' },
  { width: 375, height: 667, name: '375x667' },
  { width: 390, height: 844, name: '390x844' },
  { width: 430, height: 932, name: '430x932' },
];

const RUNS_PER_VIEWPORT = 5;
const OBSERVATION_TIME_MS = 10000;
const BASE_URL = 'http://127.0.0.1:4174';

async function runTest(viewport, runNumber, useThrottling = false) {
  const browser = await chromium.launch({
    headless: true,
    args: ['--disable-web-security', '--disable-features=IsolateOrigins,site-per-process'],
  });

  const context = await browser.newContext({
    viewport,
    deviceScaleFactor: 1,
  });

  if (useThrottling) {
    const client = await context.newCDPSession(await context.newPage());
    await client.send('Network.enable');
    await client.send('Network.emulateNetworkConditions', {
      offline: false,
      downloadThroughput: 1.6 * 1024 * 1024 / 8,
      uploadThroughput: 750 * 1024 / 8,
      latency: 40,
    });
    await client.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  }

  const page = await context.newPage();

  const layoutShifts = [];
  const geometrySnapshots = [];

  await page.exposeFunction('logLayoutShift', (entry) => {
    layoutShifts.push({
      value: entry.value,
      hadRecentInput: entry.hadRecentInput,
      lastInputTime: entry.lastInputTime,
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

    // Capture geometry at multiple time points
    for (let t = 0; t <= OBSERVATION_TIME_MS; t += 1000) {
      await page.waitForTimeout(1000);
      const geo = await page.evaluate(() => {
        const hero = document.querySelector('.hero-visual, .hero-media, picture.hero-media, [class*="hero"]');
        const header = document.querySelector('header, .header, [class*="header"]');
        const heroContent = document.querySelector('.hero-content, [class*="hero-content"]');
        const featuredCategories = document.querySelector('.featured-categories, [class*="featured-categories"]');
        const heroAccentLine = document.querySelector('.hero-accent-line, [class*="hero-accent"]');
        const heroImage = document.querySelector('.hero-image');

        const getRect = (el) => el ? {
          x: el.getBoundingClientRect().x,
          y: el.getBoundingClientRect().y,
          width: el.getBoundingClientRect().width,
          height: el.getBoundingClientRect().height,
        } : null;

        return {
          timestamp: performance.now(),
          hero: getRect(hero),
          header: getRect(header),
          heroContent: getRect(heroContent),
          featuredCategories: getRect(featuredCategories),
          heroAccentLine: getRect(heroAccentLine),
          heroImage: getRect(heroImage),
        };
      });
      geometrySnapshots.push(geo);
    }
  } catch (e) {
    console.error(`Error during test: ${e.message}`);
  }

  await browser.close();

  return {
    viewport: viewport.name,
    run: runNumber,
    throttled: useThrottling,
    layoutShifts,
    totalShiftValue: layoutShifts.reduce((sum, s) => sum + s.value, 0),
    shiftCount: layoutShifts.length,
    geometrySnapshots,
  };
}

async function main() {
  const allResults = [];

  for (const viewport of VIEWPORTS) {
    console.log(`\n=== Testing ${viewport.name} ===`);

    // Non-throttled runs
    for (let i = 1; i <= RUNS_PER_VIEWPORT; i++) {
      console.log(`  Run ${i}/${RUNS_PER_VIEWPORT} (no throttling)...`);
      const result = await runTest(viewport, i, false);
      allResults.push(result);
      console.log(`    Shifts: ${result.shiftCount}, Total CLS: ${result.totalShiftValue.toFixed(6)}`);
      if (result.shiftCount > 0) {
        result.layoutShifts.forEach((s, idx) => {
          console.log(`      Shift ${idx + 1}: value=${s.value.toFixed(6)}, startTime=${s.startTime.toFixed(0)}ms, sources=${s.sources.map(src => src.node).join(', ')}`);
          s.sources.forEach(src => {
            if (src.previousRect && src.currentRect) {
              console.log(`        ${src.node}: prev=${JSON.stringify(src.previousRect)} -> curr=${JSON.stringify(src.currentRect)}`);
            }
          });
        });
      }
      // Log final geometry
      const lastGeo = result.geometrySnapshots[result.geometrySnapshots.length - 1];
      if (lastGeo) {
        console.log(`    Final: heroContent=${lastGeo.heroContent ? `${lastGeo.heroContent.width.toFixed(2)}x${lastGeo.heroContent.height.toFixed(2)}` : 'N/A'}, heroImage=${lastGeo.heroImage ? `${lastGeo.heroImage.width.toFixed(2)}x${lastGeo.heroImage.height.toFixed(2)}` : 'N/A'}, header=${lastGeo.header ? `${lastGeo.header.height.toFixed(2)}px` : 'N/A'}`);
      }
    }

    // Throttled runs
    for (let i = 1; i <= RUNS_PER_VIEWPORT; i++) {
      console.log(`  Run ${i}/${RUNS_PER_VIEWPORT} (throttled: 4x CPU, Slow 3G)...`);
      const result = await runTest(viewport, i, true);
      allResults.push(result);
      console.log(`    Shifts: ${result.shiftCount}, Total CLS: ${result.totalShiftValue.toFixed(6)}`);
      if (result.shiftCount > 0) {
        result.layoutShifts.forEach((s, idx) => {
          console.log(`      Shift ${idx + 1}: value=${s.value.toFixed(6)}, startTime=${s.startTime.toFixed(0)}ms, sources=${s.sources.map(src => src.node).join(', ')}`);
          s.sources.forEach(src => {
            if (src.previousRect && src.currentRect) {
              console.log(`        ${src.node}: prev=${JSON.stringify(src.previousRect)} -> curr=${JSON.stringify(src.currentRect)}`);
            }
          });
        });
      }
      const lastGeo = result.geometrySnapshots[result.geometrySnapshots.length - 1];
      if (lastGeo) {
        console.log(`    Final: heroContent=${lastGeo.heroContent ? `${lastGeo.heroContent.width.toFixed(2)}x${lastGeo.heroContent.height.toFixed(2)}` : 'N/A'}, heroImage=${lastGeo.heroImage ? `${lastGeo.heroImage.width.toFixed(2)}x${lastGeo.heroImage.height.toFixed(2)}` : 'N/A'}, header=${lastGeo.header ? `${lastGeo.header.height.toFixed(2)}px` : 'N/A'}`);
      }
    }
  }

  // Save results
  fs.writeFileSync(
    'cls-mobile-test-results.json',
    JSON.stringify(allResults, null, 2)
  );

  // Summary
  console.log('\n\n=== SUMMARY ===');
  for (const viewport of VIEWPORTS) {
    const viewportResults = allResults.filter(r => r.viewport === viewport.name);
    const nonThrottled = viewportResults.filter(r => !r.throttled);
    const throttled = viewportResults.filter(r => r.throttled);

    console.log(`\n${viewport.name}:`);
    console.log(`  Non-throttled: ${nonThrottled.length} runs, shifts in ${nonThrottled.filter(r => r.shiftCount > 0).length} runs`);
    console.log(`  Throttled: ${throttled.length} runs, shifts in ${throttled.filter(r => r.shiftCount > 0).length} runs`);

    const allShifts = viewportResults.flatMap(r => r.layoutShifts);
    if (allShifts.length > 0) {
      const uniqueSources = new Set(allShifts.flatMap(s => s.sources.map(src => src.node)));
      console.log(`  Unique shift sources: ${[...uniqueSources].join(', ')}`);
      
      // Per-source contribution
      const sourceContributions = {};
      allShifts.forEach(s => {
        s.sources.forEach(src => {
          if (!sourceContributions[src.node]) sourceContributions[src.node] = 0;
          sourceContributions[src.node] += s.value;
        });
      });
      console.log(`  Per-source CLS: ${Object.entries(sourceContributions).map(([k,v]) => `${k}=${v.toFixed(6)}`).join(', ')}`);
    }

    // Geometry stability check
    const allGeo = viewportResults.flatMap(r => r.geometrySnapshots);
    if (allGeo.length > 0) {
      const hcHeights = allGeo.map(g => g.heroContent?.height).filter(h => h != null);
      const hcWidths = allGeo.map(g => g.heroContent?.width).filter(w => w != null);
      const hiHeights = allGeo.map(g => g.heroImage?.height).filter(h => h != null);
      const hiWidths = allGeo.map(g => g.heroImage?.width).filter(w => w != null);
      const headerHeights = allGeo.map(g => g.header?.height).filter(h => h != null);

      if (hcHeights.length > 0) {
        const minH = Math.min(...hcHeights), maxH = Math.max(...hcHeights);
        const minW = Math.min(...hcWidths), maxW = Math.max(...hcWidths);
        console.log(`  heroContent height range: ${minH.toFixed(2)} - ${maxH.toFixed(2)} (delta: ${(maxH - minH).toFixed(2)})`);
        console.log(`  heroContent width range: ${minW.toFixed(2)} - ${maxW.toFixed(2)} (delta: ${(maxW - minW).toFixed(2)})`);
      }
      if (hiHeights.length > 0) {
        const minH = Math.min(...hiHeights), maxH = Math.max(...hiHeights);
        const minW = Math.min(...hiWidths), maxW = Math.max(...hiWidths);
        console.log(`  heroImage height range: ${minH.toFixed(2)} - ${maxH.toFixed(2)} (delta: ${(maxH - minH).toFixed(2)})`);
        console.log(`  heroImage width range: ${minW.toFixed(2)} - ${maxW.toFixed(2)} (delta: ${(maxW - minW).toFixed(2)})`);
      }
      if (headerHeights.length > 0) {
        const minHH = Math.min(...headerHeights), maxHH = Math.max(...headerHeights);
        console.log(`  Header height range: ${minHH.toFixed(2)} - ${maxHH.toFixed(2)} (delta: ${(maxHH - minHH).toFixed(2)})`);
      }
    }
  }

  console.log('\nResults saved to cls-mobile-test-results.json');
}

main().catch(console.error);