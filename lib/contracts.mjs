export function normalizeUsgsFeature(feature) {
  const coordinates = feature?.geometry?.coordinates;
  const properties = feature?.properties ?? {};
  if (!Array.isArray(coordinates) || coordinates.length < 2) return null;
  const longitude = Number(coordinates[0]);
  const latitude = Number(coordinates[1]);
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude) || Math.abs(longitude) > 180 || Math.abs(latitude) > 90) return null;
  const time = Number(properties.time);
  const id = String(feature.id ?? properties.code ?? "").trim();
  if (!id) return null;
  return {
    id,
    kind: "earthquake",
    title: String(properties.title ?? properties.place ?? "Earthquake observation"),
    detail: String(properties.place ?? "USGS catalog observation"),
    source: "USGS ComCat",
    sourceUrl: typeof properties.url === "string" ? properties.url : null,
    observedAt: Number.isFinite(time) ? new Date(time).toISOString() : null,
    longitude,
    latitude,
    magnitude: Number.isFinite(Number(properties.mag)) ? Number(properties.mag) : null
  };
}

export function normalizeEonetFeature(feature, index = 0) {
  const coordinates = feature?.geometry?.coordinates;
  const properties = feature?.properties ?? {};
  if (feature?.geometry?.type !== "Point" || !Array.isArray(coordinates) || coordinates.length < 2) return null;
  const longitude = Number(coordinates[0]);
  const latitude = Number(coordinates[1]);
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude) || Math.abs(longitude) > 180 || Math.abs(latitude) > 90) return null;
  const sourceUrl = typeof properties.link === "string" ? properties.link : null;
  const eventId = sourceUrl?.match(/\/events\/([^/?#]+)/)?.[1] ?? String(feature.id ?? "").trim();
  const observedAt = typeof properties.date === "string" && Number.isFinite(Date.parse(properties.date))
    ? new Date(properties.date).toISOString()
    : null;
  const stableId = eventId || [
    String(properties.title ?? "event").toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 48),
    observedAt ?? "undated",
    longitude.toFixed(4),
    latitude.toFixed(4),
    index
  ].join("-");
  return {
    id: "eonet-" + stableId,
    kind: "hazard",
    title: String(properties.title ?? "NASA EONET event"),
    detail: String(properties.description ?? "Latest source-provided event location"),
    source: "NASA EONET v3",
    sourceUrl,
    observedAt,
    longitude,
    latitude,
    magnitude: null
  };
}

// EONET can return a sequence of points for the same moving event.
// Keep its latest dated coordinate in the situation map; the source URL retains the full record.
export function normalizeEonetFeatures(features) {
  const latestByEvent = new Map();
  for (const [index, feature] of (Array.isArray(features) ? features : []).entries()) {
    const item = normalizeEonetFeature(feature, index);
    if (!item) continue;
    const eventId = item.sourceUrl?.match(/\/events\/([^/?#]+)/)?.[1] ?? item.id;
    const previous = latestByEvent.get(eventId);
    const currentTime = item.observedAt ? Date.parse(item.observedAt) : Number.NEGATIVE_INFINITY;
    const previousTime = previous?.observedAt ? Date.parse(previous.observedAt) : Number.NEGATIVE_INFINITY;
    if (!previous || currentTime >= previousTime) latestByEvent.set(eventId, item);
  }
  return Array.from(latestByEvent.values());
}

export function normalizeKevVulnerabilities(vulnerabilities, limit = 20) {
  if (!Array.isArray(vulnerabilities)) return [];
  return vulnerabilities
    .filter(item => typeof item?.cveID === "string" && /^CVE-\d{4}-\d{4,}$/.test(item.cveID))
    .sort((a, b) => String(b.dateAdded ?? "").localeCompare(String(a.dateAdded ?? "")))
    .slice(0, Math.max(0, limit))
    .map(item => ({
      cveID: String(item.cveID),
      vendorProject: String(item.vendorProject ?? ""),
      product: String(item.product ?? ""),
      vulnerabilityName: String(item.vulnerabilityName ?? ""),
      dateAdded: String(item.dateAdded ?? ""),
      dueDate: String(item.dueDate ?? "")
    }));
}

export function sourceStatus(sourceId, label, value, error) {
  if (error) return { id: sourceId, label, status: "unavailable", count: null, updatedAt: null, error: String(error).slice(0, 180) };
  const count = Array.isArray(value) ? value.length : 0;
  return { id: sourceId, label, status: "connected", count, updatedAt: new Date().toISOString(), error: null };
}


function decodeXmlText(value) {
  return String(value ?? "")
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCodePoint(parseInt(code, 16)))
    .replace(/\s+/g, " ")
    .trim();
}

function xmlTag(block, name) {
  const match = block.match(new RegExp("<" + name + "\\\\b[^>]*>([\\\\s\\\\S]*?)<\\\\/" + name + ">", "i"));
  return match ? decodeXmlText(match[1]) : "";
}

export function parseRssFeedItems(xml, sourceLabel, limit = 20) {
  if (typeof xml !== "string" || !xml.trim() || !/^\s*(<\?xml|<rss|<feed)/i.test(xml)) return [];
  const items = [...xml.matchAll(/<item\b[\s\S]*?<\/item>/gi)].slice(0, Math.max(0, limit));
  const results = [];
  for (const match of items) {
    const block = match[0];
    const title = xmlTag(block, "title");
    const link = xmlTag(block, "link");
    const published = xmlTag(block, "pubDate") || xmlTag(block, "published") || xmlTag(block, "updated");
    if (!title || !link) continue;
    let parsed;
    try { parsed = new URL(link); } catch { continue; }
    if (parsed.protocol !== "https:" || parsed.username || parsed.password) continue;
    const date = published && Number.isFinite(Date.parse(published)) ? new Date(published).toISOString() : null;
    results.push({
      title: title.slice(0, 500),
      url: parsed.toString(),
      domain: parsed.hostname,
      publishedAt: date,
      sourceLabel: String(sourceLabel).slice(0, 80)
    });
  }
  return results;
}
