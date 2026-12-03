import { chromium } from 'playwright';

(async () => {
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  
  // Set viewport for desktop
  await page.setViewportSize({ width: 1440, height: 900 });
  
  // Go to checkout
  await page.goto('http://localhost:5173/checkout', { waitUntil: 'networkidle' });
  
  // Wait for content to load
  await page.waitForTimeout(3000);
  
  // Take desktop screenshot
  await page.screenshot({ path: 'checkout-desktop.png', fullPage: true });
  
  // Set viewport for mobile
  await page.setViewportSize({ width: 375, height: 812 });
  await page.waitForTimeout(1000);
  
  // Take mobile screenshot
  await page.screenshot({ path: 'checkout-mobile.png', fullPage: true });
  
  await browser.close();
  console.log('Screenshots saved');
})();