import { NextResponse } from "next/server";
import {
  normalizeEonetFeatures,
  normalizeKevVulnerabilities,
  normalizeUsgsFeature,
  parseRssFeedItems
} from "@/lib/contracts.mjs";
import type { IntelligencePayload, MarketMovement, Observation, SourceHealth } from "@/lib/contracts";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

type JsonRecord = Record<string, unknown>;
type SourceResult<T> = { value: T; error: null } | { value: null; error: string };

async function getJson<T>(url: string, timeoutMs = 7000): Promise<T> {
  const response = await fetch(url, {
    headers: { Accept: "application/json" },
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!response.ok) throw new Error("HTTP " + response.status);
  return response.json() as Promise<T>;
}

async function safeSource<T>(
  url: string,
  transform: (value: JsonRecord) => T,
  timeoutMs = 7000
): Promise<SourceResult<T>> {
  try {
    return { value: transform(await getJson<JsonRecord>(url, timeoutMs)), error: null };
  } catch (error) {
    return { value: null, error: error instanceof Error ? error.message : "Upstream unavailable" };
  }
}

async function getText(url: string, timeoutMs = 7000): Promise<string> {
  const response = await fetch(url, {
    headers: { Accept: "application/rss+xml, application/xml, text/xml;q=0.9" },
    cache: "no-store",
    signal: AbortSignal.timeout(timeoutMs)
  });
  if (!response.ok) throw new Error("HTTP " + response.status);
  const body = await response.text();
  if (!body || body.length > 2_000_000) throw new Error("RSS body empty or oversized");
  return body;
}

async function safeRssFeeds(): Promise<SourceResult<IntelligencePayload["news"]>> {
  const feeds = [
    { label: "BBC World", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
    { label: "The Guardian World", url: "https://www.theguardian.com/world/rss" },
    { label: "Deutsche Welle", url: "https://rss.dw.com/rdf/rss-en-all" }
  ];
  const results = await Promise.all(feeds.map(async feed => {
    try {
      const xml = await getText(feed.url, 6500);
      return { label: feed.label, items: parseRssFeedItems(xml, feed.label, 12), error: null as string | null };
    } catch (error) {
      return { label: feed.label, items: [], error: error instanceof Error ? error.message : "RSS unavailable" };
    }
  }));
  const items = results.flatMap(result => result.items)
    .filter((item, index, all) => all.findIndex(other => other.url === item.url) === index)
    .sort((a, b) => (b.publishedAt ?? "").localeCompare(a.publishedAt ?? ""))
    .slice(0, 24);
  if (items.length) return { value: items, error: null };
  const failed = results.filter(result => result.error).length;
  return { value: null, error: failed === feeds.length ? "All publisher RSS feeds unavailable" : "No valid RSS headlines returned" };
}

function status(id: string, label: string, result: SourceResult<unknown[]>): SourceHealth {
  return result.error
    ? { id, label, status: "unavailable", count: null, updatedAt: null, error: String(result.error).slice(0,180) }
    : { id, label, status: "connected", count: (result.value ?? []).length, updatedAt: new Date().toISOString(), error: null };
}

export async function GET() {
  const usgsUrl = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson";
  const eonetUrl = "https://eonet.gsfc.nasa.gov/api/v3/events/geojson?status=open&limit=100&days=30";
  const gdeltUrl = new URL("https://api.gdeltproject.org/api/v2/doc/doc");
  gdeltUrl.search = new URLSearchParams({
    query: '("earthquake" OR "wildfire" OR "flood" OR "cyclone" OR "sanctions" OR "cyberattack" OR "central bank")',
    mode: "ArtList", format: "json", maxrecords: "20", timespan: "24h", sort: "DateDesc"
  }).toString();
  const cisaUrl = "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json";
  const binanceUrl = "https://data-api.binance.vision/api/v3/ticker/24hr?symbols=" + encodeURIComponent(JSON.stringify(["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT", "ADAUSDT"]));

  const [usgs, eonet, gdelt, rss, cisa, binance] = await Promise.all([
    safeSource<Observation[]>(usgsUrl, data => Array.isArray(data.features)
      ? data.features.map(normalizeUsgsFeature).filter(Boolean) as Observation[] : []),
    safeSource<Observation[]>(eonetUrl, data =>
      normalizeEonetFeatures(Array.isArray(data.features) ? data.features : []) as Observation[]),
    safeSource<IntelligencePayload["news"]>(gdeltUrl.toString(), data =>
      Array.isArray(data.articles) ? data.articles.slice(0,20).map((item: any)=>({
        title:String(item.title??"Untitled article"),url:String(item.url??""),
        domain:String(item.domain??item.source??"Unknown publisher"),
        publishedAt:typeof item.seendate==="string"?item.seendate:null,
        sourceLabel:"GDELT DOC 2.0"
      })).filter(item=>item.url.startsWith("https://")):[],12000),
    safeRssFeeds(),
    safeSource<IntelligencePayload["kev"]>(cisaUrl, data => normalizeKevVulnerabilities(data.vulnerabilities,20)),
    safeSource<MarketMovement[]>(binanceUrl, data=>Array.isArray(data)?data.map((item:any)=>({
      symbol:String(item.symbol??""),changePercent:Number(item.priceChangePercent),
      closeTimeUtc:Number.isFinite(Number(item.closeTime))?new Date(Number(item.closeTime)).toISOString():null
    })).filter(item=>item.symbol&&Number.isFinite(item.changePercent)):[])
  ]);

  const observations=[...(usgs.value??[]),...(eonet.value??[])];
  const gdeltNews=gdelt.value??[];
  const useRss=gdeltNews.length===0 && !rss.error;
  const news=gdeltNews.length?gdeltNews:(rss.value??[]);
  const sources:SourceHealth[]=[
    status("usgs","USGS Earthquake Feed",usgs),
    status("eonet","NASA EONET v3",eonet),
    status("gdelt","GDELT DOC 2.0",gdelt),
    status("news-rss",useRss?"Publisher RSS fallback":"Publisher RSS fallback (standby)",rss),
    status("cisa","CISA KEV",cisa),
    status("binance","Binance public market data",binance)
  ];
  const good=sources.filter(source=>source.status==="connected").length;
  const payload:IntelligencePayload={
    status:good===0?"unavailable":good===sources.length?"connected":"partial",
    generatedAt:new Date().toISOString(),
    observations,
    news,
    kev:cisa.value??[],
    markets:binance.value??[],
    sources
  };
  return NextResponse.json(payload,{
    status:good===0?503:200,
    headers:{"Cache-Control":"public, s-maxage=120, stale-while-revalidate=300"}
  });
}
