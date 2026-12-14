export function normalizeUsgsFeature(feature) {
  const coordinates = feature?.geometry?.coordinates;
  const properties = feature?.properties ?? {};
  if (!Array.isArray(coordinates) || coordinates.length < 2) return null;
  const longitude = Number(coordinates[0]);
  const latitude = Number(coordinates[1]);
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude) || Math.abs(longitude) > 180 || Math.abs(latitude) > 90) return null;
  const time = Number(properties.time);
  return {
    id: String(feature.id ?? properties.code ?? ""),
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

export function normalizeEonetFeature(feature) {
  const coordinates = feature?.geometry?.coordinates;
  const properties = feature?.properties ?? {};
  if (feature?.geometry?.type !== "Point" || !Array.isArray(coordinates) || coordinates.length < 2) return null;
  const longitude = Number(coordinates[0]);
  const latitude = Number(coordinates[1]);
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude) || Math.abs(longitude) > 180 || Math.abs(latitude) > 90) return null;
  return {
    id: String(feature.id ?? ""),
    kind: "hazard",
    title: String(properties.title ?? "NASA EONET event"),
    detail: String(properties.description ?? "Open natural-event observation"),
    source: "NASA EONET v3",
    sourceUrl: typeof properties.link === "string" ? properties.link : null,
    observedAt: typeof properties.date === "string" ? properties.date : null,
    longitude,
    latitude,
    magnitude: null
  };
}

export function sourceStatus(sourceId, label, value, error) {
  if (error) return { id: sourceId, label, status: "unavailable", count: null, updatedAt: null, error: String(error).slice(0, 180) };
  const count = Array.isArray(value) ? value.length : 0;
  return { id: sourceId, label, status: "connected", count, updatedAt: new Date().toISOString(), error: null };
}
