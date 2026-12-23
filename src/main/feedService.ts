import { parseFeed, parseOpml, generateOpml } from 'feedsmith';
import type { AnyFeed } from 'feedsmith';
import FeedParser from 'feedparser';
import { Readable } from 'stream';
import {
  addFeed,
  getFeeds,
  getFeedById,
  getFeedByUrl,
  updateFeed,
  deleteFeed,
  addArticle,
  getFeedCategories,
  addFeedCategory,
  type Feed,
  type Article,
  type FeedCategory,
} from './db';
import log from 'electron-log/main';
import { tMain } from './i18n';

/** 单个订阅最多收集的条目数（防止超大 feed 导致内存暴涨） */
const MAX_ITEMS = 500;

type FeedItem = {
  guid: string | null;
  title: string;
  url: string | null;
  author: string | null;
  content: string | null;
  summary: string | null;
  publishedAt: string | null;
};

/**
 * feedparser 条目：其类型未声明 content:encoded 字段（库类型缺口），
 * 实际由 feedparser 解析后挂在条目上，这里补一个最小局部类型
 */
type FeedParserItemWithEncoded = FeedParser.Item & { 'content:encoded'?: string };

/**
 * 用 feedparser 以流式方式解析 XML/Atom/RSS feed。
 * 最多收集 `MAX_ITEMS` 条后即销毁流，避免把整个 XML DOM 加载进内存。
 */
function streamParseFeed(
  stream: Readable,
  feedUrl: string,
): Promise<{
  title: string;
  description: string | null;
  siteUrl: string | null;
  items: FeedItem[];
}> {
  return new Promise((resolve, reject) => {
    const fp = new FeedParser({ feedurl: feedUrl });
    const items: FeedItem[] = [];
    let meta: FeedParser.Meta | null = null;

    fp.on('meta', (m: FeedParser.Meta) => {
      meta = m;
    });

    fp.on('data', (item: FeedParser.Item) => {
      if (items.length >= MAX_ITEMS) {
        fp.destroy();
        return;
      }
      items.push({
        guid: item.guid ?? item.link ?? null,
        title: item.title ?? 'Untitled',
        url: item.link ?? null,
        author: item.author ?? null,
        // feedparser 在存在 content:encoded 时会把它合并进 summary
        content: (item as FeedParserItemWithEncoded)['content:encoded'] ?? item.description ?? null,
        summary: item.summary ?? item.description ?? null,
        publishedAt: item.pubdate
          ? new Date(item.pubdate).toISOString()
          : item.date
            ? new Date(item.date).toISOString()
            : null,
      });
    });

    fp.on('error', (err: Error) => {
      reject(err);
    });

    fp.on('end', () => {
      resolve({
        title: meta?.title ?? new URL(feedUrl).hostname,
        description: meta?.description ?? null,
        siteUrl: meta?.link ?? null,
        items,
      });
    });

    // 把抓取到的响应体以管道方式喂给 feedparser
    stream.pipe(fp);
  });
}

/** 去除 markdown 内容开头的 YAML frontmatter（--- ... ---）。 */
function stripFrontmatter(raw: string | null): string | null {
  if (!raw) return raw;
  const trimmed = raw.trimStart();
  if (!trimmed.startsWith('---')) return raw;
  const end = trimmed.indexOf('---', 3);
  if (end === -1) return raw;
  return trimmed.slice(end + 3).trimStart();
}

/** 把任意值收敛为 string|null。feedsmith 可能返回 { type, value } 这类对象。 */
function toStr(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (typeof v === 'string') return v;
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (typeof v === 'object') {
    // feedsmith 会包装部分字段：{ type: 'html', value: '...' }
    const obj = v as Record<string, unknown>;
    if ('value' in obj && typeof obj.value === 'string') return obj.value;
    if ('_text' in obj && typeof obj._text === 'string') return obj._text;
    // content:encoded 可能是 { encoded: '...' }
    if ('encoded' in obj && typeof obj.encoded === 'string') return obj.encoded;
    // Atom content 可能是 { _: '...' } 之类结构
    if ('_' in obj && typeof obj._ === 'string') return obj._;
    return null;
  }
  return String(v);
}

/**
 * feedsmith 各格式（RSS/Atom/JSON Feed/RDF）条目的宽松结构：
 * 同名字段在不同格式下类型不一致（如 link 可能是 { href } 或其数组、
 * author 可能是 { name } 或字符串），这里按实际读取方式放宽为 unknown，
 * 读取结果统一交给 toStr 收敛为 string|null
 */
interface LooseFeedEntry {
  id?: unknown;
  guid?: unknown;
  title?: unknown;
  url?: unknown;
  external_url?: unknown;
  link?: { href?: unknown } | Array<{ href?: unknown }>;
  author?: { name?: unknown };
  creator?: unknown;
  content?: { value?: unknown };
  content_html?: unknown;
  summary?: { value?: unknown };
  description?: unknown;
  'content:encoded'?: unknown;
  published?: unknown;
  updated?: unknown;
  date?: unknown;
  pubDate?: unknown;
  date_published?: unknown;
  date_modified?: unknown;
}

// feedsmith v3：parseFeed 返回 AnyFeed<string>（TDate 默认 string），
// 用 ReturnType 会实例化为 AnyFeed<unknown> 导致调用点类型不匹配，故显式标注
function domParseItems(parsed: AnyFeed<string>): FeedItem[] {
  const { format, feed } = parsed;
  const items: FeedItem[] = [];

  // feedsmith 的联合类型中 Atom 用 entries 而非 items，没有统一的 items 字段（库类型缺口）；
  // 断言目标额外声明共有字段 title，是为了避免全可选目标触发 TS 弱类型检查
  const looseFeed = feed as { title?: unknown; items?: unknown[] };

  for (const item of looseFeed.items ?? []) {
    let guid: string | null = null;
    let title = 'Untitled';
    let url: string | null = null;
    let author: string | null = null;
    let content: string | null = null;
    let summary: string | null = null;
    let publishedAt: string | null = null;

    if (format === 'atom') {
      const entry = item as LooseFeedEntry;
      guid = toStr(entry.id);
      title = toStr(entry.title) ?? 'Untitled';
      const link = Array.isArray(entry.link) ? entry.link[0] : entry.link;
      url = toStr(link?.href);
      author = toStr(entry.author?.name);
      content = toStr(entry.content?.value ?? entry.content);
      summary = toStr(entry.summary?.value ?? entry.summary);
      publishedAt = toStr(entry.published ?? entry.updated);
    } else if (format === 'json') {
      const entry = item as LooseFeedEntry;
      guid = toStr(entry.id);
      title = toStr(entry.title) ?? 'Untitled';
      url = toStr(entry.url ?? entry.external_url);
      author = toStr(entry.author?.name ?? entry.author);
      content = toStr(entry.content_html ?? entry.content);
      summary = toStr(entry.summary);
      publishedAt = toStr(entry.date_published ?? entry.date_modified);
    } else {
      // RSS / RDF
      const entry = item as LooseFeedEntry;
      guid = toStr(entry.guid ?? entry.id ?? entry.link);
      title = toStr(entry.title) ?? 'Untitled';
      url = toStr(entry.link);
      author = toStr(entry.creator ?? entry.author);
      content = toStr(entry['content:encoded'] ?? entry.content ?? entry.description);
      summary = toStr(entry.description);
      publishedAt = toStr(entry.pubDate ?? entry.date);
    }

    items.push({
      guid,
      title,
      url,
      author,
      content: stripFrontmatter(content),
      summary: stripFrontmatter(summary),
      publishedAt,
    });
  }

  return items;
}

export async function fetchAndParseFeed(url: string): Promise<{
  title: string;
  description: string | null;
  siteUrl: string | null;
  faviconUrl: string | null;
  items: FeedItem[];
}> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 60000);

  try {
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        'User-Agent': 'JotMe RSS Reader/1.0',
        Accept:
          'application/rss+xml, application/atom+xml, application/xml, application/json, text/xml, */*',
      },
    });
    clearTimeout(timeout);

    if (!res.ok) throw new Error(`HTTP ${res.status}: ${res.statusText}`);

    const contentType = res.headers.get('content-type') ?? '';
    const isJson =
      contentType.includes('json') || url.endsWith('.json') || url.endsWith('.jsonfeed');

    // 把响应文本缓冲下来，再用 feedsmith（基于 DOM 的解析器）解析。
    // feedparser 的流式管道在 Web Streams 与 Node.js streams 之间存在兼容问题
    // （stream.push() 在 EOF 之后调用）。feedsmith 能在同一条代码路径里
    // 可靠地处理所有格式（RSS、Atom、JSON Feed）。
    const text = await res.text();
    if (isJson) {
      const json = JSON.parse(text);
      const parsed = { format: 'json' as const, feed: json };
      const items = domParseItems(parsed);
      return {
        title: parsed.feed.title ?? new URL(url).hostname,
        description: parsed.feed.description ?? null,
        siteUrl: typeof parsed.feed.link === 'string' ? parsed.feed.link : null,
        faviconUrl: null,
        items,
      };
    }

    const parsed = parseFeed(text);
    const items = domParseItems(parsed);
    // RSS/RDF/JSON Feed 有 description 与 link，Atom 对应字段是 subtitle/links（库类型缺口，
    // 联合类型无法直接访问共有字段），断言目标声明共有字段 title 以避免触发 TS 弱类型检查
    const feedMeta = parsed.feed as {
      title?: unknown;
      description?: string;
      link?: string;
    };
    return {
      title: (parsed.feed.title as string) ?? new URL(url).hostname,
      description: feedMeta.description ?? null,
      siteUrl: feedMeta.link ?? null,
      faviconUrl: null,
      items,
    };
  } finally {
    clearTimeout(timeout);
  }
}

export async function subscribeFeed(url: string, categoryId?: number | null): Promise<Feed> {
  const existing = getFeedByUrl(url);
  if (existing) throw new Error('该订阅已存在');

  const info = await fetchAndParseFeed(url);
  const feed = addFeed(
    url,
    info.title,
    info.description,
    info.siteUrl,
    info.faviconUrl,
    categoryId ?? null,
  );

  let imported = 0;
  for (const item of info.items) {
    const publishedAt = item.publishedAt ? new Date(item.publishedAt).toISOString() : null;
    const result = addArticle(
      feed.id,
      item.guid,
      item.title,
      item.url,
      item.author,
      item.content,
      item.summary,
      publishedAt,
    );
    if (result) imported++;
  }

  updateFeed(feed.id, { last_fetched_at: new Date().toISOString() });
  log.info(`[RSS] 已订阅「${info.title}」，导入 ${imported} 篇文章`);
  return getFeedById(feed.id)!;
}

export async function refreshFeed(
  feedId: number,
): Promise<{ newArticles: number; updated: number }> {
  const feed = getFeedById(feedId);
  if (!feed) throw new Error('未找到该订阅');

  const info = await fetchAndParseFeed(feed.url);
  let newArticles = 0;
  for (const item of info.items) {
    const publishedAt = item.publishedAt ? new Date(item.publishedAt).toISOString() : null;
    const result = addArticle(
      feed.id,
      item.guid,
      item.title,
      item.url,
      item.author,
      item.content,
      item.summary,
      publishedAt,
    );
    if (result) newArticles++;
  }

  updateFeed(feedId, {
    title: info.title,
    description: info.description,
    site_url: info.siteUrl,
    last_fetched_at: new Date().toISOString(),
  });

  return { newArticles, updated: info.items.length };
}

export async function refreshAllFeeds(): Promise<
  { feedId: number; result: { newArticles: number; updated: number } }[]
> {
  const feeds = getFeeds();
  const results: { feedId: number; result: { newArticles: number; updated: number } }[] = [];
  for (const feed of feeds) {
    if (feed.is_muted) continue;
    try {
      const result = await refreshFeed(feed.id);
      results.push({ feedId: feed.id, result });
    } catch (e) {
      log.warn(`[RSS] 刷新订阅 ${feed.id} 失败: ${e}`);
    }
  }
  return results;
}

export function importOpmlData(xml: string): { feeds: Feed[]; categories: FeedCategory[] } {
  const opml = parseOpml(xml);
  const importedFeeds: Feed[] = [];
  const importedCategories: FeedCategory[] = [];

  function processOutlines(outlines: any[], parentId?: number) {
    for (const outline of outlines ?? []) {
      if (outline.xmlUrl || outline.xmlurl) {
        // 这是一个订阅源
        const feedUrl = outline.xmlUrl ?? outline.xmlurl;
        const existing = getFeedByUrl(feedUrl);
        if (!existing) {
          try {
            const catId = parentId ?? null;
            const feed = addFeed(
              feedUrl,
              outline.title ?? outline.text ?? feedUrl,
              null,
              outline.htmlUrl ?? outline.htmlurl ?? null,
              null,
              catId,
            );
            importedFeeds.push(feed);
          } catch (e) {
            log.warn(`[RSS] 导入订阅失败 ${feedUrl}: ${e}`);
          }
        }
      } else if (outline.outlines?.length) {
        // 这是一个分类
        const cat = addFeedCategory(outline.title ?? outline.text ?? 'Untitled');
        importedCategories.push(cat);
        processOutlines(outline.outlines, cat.id);
      }
    }
  }

  processOutlines(opml.body?.outlines ?? []);
  return { feeds: importedFeeds, categories: importedCategories };
}

export function generateOpmlData(): string {
  const categories = getFeedCategories();
  const feeds = getFeeds();

  const categoryMap = new Map<number, Feed[]>();
  const uncategorizedFeeds: Feed[] = [];
  for (const feed of feeds) {
    if (feed.category_id) {
      const arr = categoryMap.get(feed.category_id) ?? [];
      arr.push(feed);
      categoryMap.set(feed.category_id, arr);
    } else {
      uncategorizedFeeds.push(feed);
    }
  }

  const outlines: any[] = [];

  for (const cat of categories) {
    const catFeeds = categoryMap.get(cat.id) ?? [];
    if (catFeeds.length === 0) continue;
    outlines.push({
      text: cat.name,
      title: cat.name,
      outlines: catFeeds.map((f) => ({
        text: f.title ?? f.url,
        title: f.title ?? f.url,
        type: 'rss',
        xmlUrl: f.url,
        htmlUrl: f.site_url ?? '',
      })),
    });
  }

  for (const feed of uncategorizedFeeds) {
    outlines.push({
      text: feed.title ?? feed.url,
      title: feed.title ?? feed.url,
      type: 'rss',
      xmlUrl: feed.url,
      htmlUrl: feed.site_url ?? '',
    });
  }

  return generateOpml({
    head: { title: tMain('opmlTitle'), dateCreated: new Date() },
    body: { outlines },
  });
}
