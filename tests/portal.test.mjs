import test from "node:test";
import assert from "node:assert/strict";
import { normalizeUsgsFeature, normalizeEonetFeature } from "../lib/contracts.mjs";

test("USGS coordinates and provenance are normalized without inventing location", () => {
  const item = normalizeUsgsFeature({
    id: "us7000test",
    geometry: { type: "Point", coordinates: [-117, 34, 8] },
    properties: { title: "M 2.1 - example", place: "Example", time: 1000, url: "https://earthquake.usgs.gov/example", mag: 2.1 }
  });
  assert.equal(item.longitude, -117);
  assert.equal(item.latitude, 34);
  assert.equal(item.source, "USGS ComCat");
  assert.equal(item.magnitude, 2.1);
});

test("invalid USGS coordinates are rejected", () => {
  assert.equal(normalizeUsgsFeature({ geometry: { coordinates: [181, 20] }, properties: {} }), null);
  assert.equal(normalizeUsgsFeature({ geometry: { coordinates: [0] }, properties: {} }), null);
});

test("EONET only maps point geometries with valid coordinates", () => {
  const item = normalizeEonetFeature({
    id: "EONET_1",
    geometry: { type: "Point", coordinates: [36.8, -1.2] },
    properties: { title: "Example wildfire", date: "2026-12-14T10:00:00Z", link: "https://eonet.gsfc.nasa.gov/example" }
  });
  assert.equal(item.kind, "hazard");
  assert.equal(item.source, "NASA EONET v3");
  assert.equal(normalizeEonetFeature({ geometry: { type: "LineString", coordinates: [] }, properties: {} }), null);
});
