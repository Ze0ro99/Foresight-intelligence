export type ObservationKind = "earthquake" | "hazard";
export interface Observation {
  id: string;
  kind: ObservationKind;
  title: string;
  detail: string;
  source: string;
  sourceUrl: string | null;
  observedAt: string | null;
  longitude: number;
  latitude: number;
  magnitude: number | null;
}
export interface SourceHealth {
  id: string;
  label: string;
  status: "connected" | "unavailable";
  count: number | null;
  updatedAt: string | null;
  error: string | null;
}
export interface MarketMovement {
  symbol: string;
  changePercent: number;
  closeTimeUtc: string | null;
}
export interface IntelligencePayload {
  status: "connected" | "partial" | "unavailable";
  generatedAt: string;
  observations: Observation[];
  news: Array<{ title: string; url: string; domain: string; publishedAt: string | null }>;
  kev: Array<{ cveID: string; vendorProject: string; product: string; vulnerabilityName: string; dateAdded: string; dueDate: string }>;
  markets: MarketMovement[];
  sources: SourceHealth[];
}
