import { NextResponse } from "next/server";
import { normalizeEonetFeature, normalizeUsgsFeature } from "@/lib/contracts.mjs";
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

async function safeSource<T>(url: string, transform: (value: JsonRecord) => T): Promise<SourceResult<T>> {
  try { return { value: transform(await getJson<JsonRecord>(url)), error: null }; }
  catch (error) { return { value: null, error: error instanceof Error ? error.message : "Upstream unavailable" }; }
}

function status(id: string, label: string, result: SourceResult<unknown[]>): SourceHealth {
  return result.error
    ? { id, label, status: "unavailable", count: null, updatedAt: null, error: result.error }
    : { id, label, status: "connected", count: (result.value ?? []).length, updatedAt: new Date().toISOString(), error: null };
}

export async function GET() {
  const usgsUrl = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/all_day.geojson";
  const eonetUrl = "https://eonet.gsfc.nasa.gov/api/v3/events/geojson?status=open&limit=100&days=30";
  const gdeltUrl = new URL("https://api.gdeltproject.org/api/v2/doc/doc");
  gdeltUrl.search = new URLSearchParams({ query: "(world OR conflict OR disaster OR cyber OR economy)", mode: "ArtList", format: "json", maxrecords: "30", timespan: "24h", sort: "HybridRel" }).toString();
  const cisaUrl = "https://www.cisa.gov/sites/default/files/feeds/known_exploited_vulnerabilities.json";
  const binanceUrl = "https://data-api.binance.vision/api/v3/ticker/24hr?symbols=" + encodeURIComponent(JSON.stringify(["BTCUSDT", "ETHUSDT", "BNBUSDT", "SOLUSDT", "XRPUSDT", "ADAUSDT"]));

  const [usgs, eonet, gdelt, cisa, binance] = await Promise.all([
    safeSource<Observation[]>(usgsUrl, data => Array.isArray(data.features) ? data.features.map(normalizeUsgsFeature).filter(Boolean) as Observation[] : []),
    safeSource<Observation[]>(eonetUrl, data => Array.isArray(data.features) ? data.features.map(normalizeEonetFeature).filter(Boolean) as Observation[] : []),
    safeSource<IntelligencePayload["news"]>(gdeltUrl.toString(), data => Array.isArray(data.articles) ? data.articles.slice(0, 30).map((item: any) => ({
      title: String(item.title ?? "Untitled article"),
      url: String(item.url ?? ""),
      domain: String(item.domain ?? item.source ?? "Unknown publisher"),
      publishedAt: typeof item.seendate === "string" ? item.seendate : null
    })).filter(item => item.url.startsWith("https://")) : []),
    safeSource<IntelligencePayload["kev"]>(cisaUrl, data => Array.isArray(data.vulnerabilities) ? data.vulnerabilities.slice(-20).reverse().map((item: any) => ({
      cveID: String(item.cveID ?? ""),
      vendorProject: String(item.vendorProject ?? ""),
      product: String(item.product ?? ""),
      vulnerabilityName: String(item.vulnerabilityName ?? ""),
      dateAdded: String(item.dateAdded ?? ""),
      dueDate: String(item.dueDate ?? "")
    })) : []),
    safeSource<MarketMovement[]>(binanceUrl, data => Array.isArray(data) ? data.map((item: any) => ({
      symbol: String(item.symbol ?? ""),
      changePercent: Number(item.priceChangePercent),
      closeTimeUtc: Number.isFinite(Number(item.closeTime)) ? new Date(Number(item.closeTime)).toISOString() : null
    })).filter(item => item.symbol && Number.isFinite(item.changePercent)) : [])
  ]);

  const observations = [...(usgs.value ?? []), ...(eonet.value ?? [])];
  const sources: SourceHealth[] = [
    status("usgs", "USGS Earthquake Feed", usgs),
    status("eonet", "NASA EONET v3", eonet),
    status("gdelt", "GDELT DOC 2.0", gdelt),
    status("cisa", "CISA KEV", cisa),
    status("binance", "Binance public market data", binance)
  ];
  const good = sources.filter(source => source.status === "connected").length;
  const payload: IntelligencePayload = {
    status: good === 0 ? "unavailable" : good === sources.length ? "connected" : "partial",
    generatedAt: new Date().toISOString(),
    observations,
    news: gdelt.value ?? [],
    kev: cisa.value ?? [],
    markets: binance.value ?? [],
    sources
  };
  return NextResponse.json(payload, {
    status: good === 0 ? 503 : 200,
    headers: { "Cache-Control": "public, s-maxage=120, stale-while-revalidate=300" }
  });
}
