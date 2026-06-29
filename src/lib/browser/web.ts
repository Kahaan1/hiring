import { parse } from "node-html-parser";
import { env } from "@/lib/env";

export interface SearchHit {
  title: string;
  url: string;
  snippet: string;
}

const UA =
  "Mozilla/5.0 (compatible; HiringAssistantBot/1.0; +https://example.com/bot)";

/**
 * Keyless web search via DuckDuckGo's HTML endpoint. No API key required, works
 * behind the agent proxy. Returns the top results as structured hits.
 */
export async function webSearch(query: string, limit = 5): Promise<SearchHit[]> {
  const res = await fetch("https://html.duckduckgo.com/html/", {
    method: "POST",
    headers: {
      "User-Agent": UA,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: new URLSearchParams({ q: query }).toString(),
  });
  if (!res.ok) throw new Error(`Search failed: ${res.status}`);
  const html = await res.text();
  const root = parse(html);
  const hits: SearchHit[] = [];
  for (const el of root.querySelectorAll(".result")) {
    const a = el.querySelector(".result__a");
    if (!a) continue;
    const snippet = el.querySelector(".result__snippet")?.textContent?.trim() ?? "";
    let href = a.getAttribute("href") ?? "";
    // DuckDuckGo wraps links in a redirect; unwrap the uddg param when present.
    const m = href.match(/[?&]uddg=([^&]+)/);
    if (m) href = decodeURIComponent(m[1]);
    hits.push({ title: a.textContent.trim(), url: href, snippet });
    if (hits.length >= limit) break;
  }
  return hits;
}

export interface PageContent {
  url: string;
  title: string;
  text: string;
  truncated: boolean;
}

/**
 * Fetches a page and extracts readable text. Defaults to a dependency-free
 * fetch; when WEB_BROWSE_MODE=playwright it renders JS-heavy pages with the
 * pre-installed Chromium.
 */
export async function browseUrl(url: string, maxChars = 6000): Promise<PageContent> {
  const html =
    env.webBrowseMode() === "playwright"
      ? await renderWithPlaywright(url)
      : await fetchHtml(url);

  const root = parse(html);
  root.querySelectorAll("script,style,noscript,svg,nav,footer,header").forEach((n) =>
    n.remove(),
  );
  const title = root.querySelector("title")?.textContent?.trim() ?? url;
  const text = (root.querySelector("body")?.textContent ?? root.textContent ?? "")
    .replace(/\s+/g, " ")
    .trim();
  const truncated = text.length > maxChars;
  return { url, title, text: text.slice(0, maxChars), truncated };
}

async function fetchHtml(url: string): Promise<string> {
  const res = await fetch(url, { headers: { "User-Agent": UA } });
  if (!res.ok) throw new Error(`Fetch failed: ${res.status} ${url}`);
  return res.text();
}

async function renderWithPlaywright(url: string): Promise<string> {
  // Imported lazily so the dependency is only loaded when this mode is used.
  const { chromium } = await import("playwright-core");
  const executablePath = env.playwrightChromiumPath() || undefined;
  const browser = await chromium.launch({ executablePath, headless: true });
  try {
    const page = await browser.newPage({ userAgent: UA });
    await page.goto(url, { waitUntil: "domcontentloaded", timeout: 30000 });
    return await page.content();
  } finally {
    await browser.close();
  }
}
