import { chromium, type Browser, type BrowserContext, type Page } from 'playwright';
import {
  type ViewportSpec,
  type ViewportSize,
  resolveViewport,
} from '../types.js';

export interface BrowserOptions {
  headless?: boolean;
  deviceScaleFactor?: number;
}

/**
 * Manages Playwright browser lifecycle and page creation.
 */
export class BrowserManager {
  private browser: Browser | null = null;
  private defaultScaleFactor: number;
  private headless: boolean;

  constructor(opts: BrowserOptions = {}) {
    this.headless = opts.headless ?? true;
    this.defaultScaleFactor = opts.deviceScaleFactor ?? 2;
  }

  async launch(): Promise<void> {
    if (this.browser) return;
    this.browser = await chromium.launch({ headless: this.headless });
  }

  async close(): Promise<void> {
    if (this.browser) {
      await this.browser.close();
      this.browser = null;
    }
  }

  /** Create a new context + page with the given viewport */
  async createPage(
    viewport: ViewportSpec,
    opts?: { deviceScaleFactor?: number },
  ): Promise<{ context: BrowserContext; page: Page; size: ViewportSize }> {
    if (!this.browser) await this.launch();
    const size = resolveViewport(viewport);
    const context = await this.browser!.newContext({
      viewport: size,
      deviceScaleFactor: opts?.deviceScaleFactor ?? this.defaultScaleFactor,
    });
    const page = await context.newPage();
    return { context, page, size };
  }

  /** Navigate to URL and wait for __flipbook__ registration */
  async navigateAndWait(
    page: Page,
    url: string,
    timeout: number = 10000,
  ): Promise<void> {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(
      () => !!(window as Window).__flipbook__,
      { timeout },
    );
  }

  get isLaunched(): boolean {
    return this.browser !== null;
  }
}
