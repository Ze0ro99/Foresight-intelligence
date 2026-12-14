import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeUsgsFeature,
  normalizeEonetFeature,
  normalizeEonetFeatures,
  normalizeKevVulnerabilities
} from "../lib/contracts.mjs";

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
  assert.equal(item.id, "us7000test");
});

test("invalid USGS coordinates and ID-less records are rejected", () => {
  assert.equal(normalizeUsgsFeature({ id:"invalid", geometry: { coordinates: [181, 20] }, properties: {} }), null);
  assert.equal(normalizeUsgsFeature({ id:"invalid", geometry: { coordinates: [0] }, properties: {} }), null);
  assert.equal(normalizeUsgsFeature({ geometry: { coordinates: [0, 0] }, properties: {} }), null);
});

test("EONET only maps point geometries with valid coordinates and stable event ID", () => {
  const item = normalizeEonetFeature({
    geometry: { type: "Point", coordinates: [36.8, -1.2] },
    properties: { title: "Example wildfire", date: "2026-12-14T10:00:00Z", link: "https://eonet.gsfc.nasa.gov/api/v3/events/EONET_1/geojson" }
  });
  assert.equal(item.kind, "hazard");
  assert.equal(item.source, "NASA EONET v3");
  assert.equal(item.id, "eonet-EONET_1");
  assert.equal(normalizeEonetFeature({ geometry: { type: "LineString", coordinates: [] }, properties: {} }), null);
});

test("EONET track points collapse to the latest point per source event", () => {
  const features = [
    { geometry: {type:"Point",coordinates:[20,10]}, properties: {title:"Cyclone",date:"2026-12-13T06:00:00Z",link:"https://eonet.gsfc.nasa.gov/api/v3/events/EONET_2/geojson"} },
    { geometry: {type:"Point",coordinates:[21,11]}, properties: {title:"Cyclone",date:"2026-12-14T06:00:00Z",link:"https://eonet.gsfc.nasa.gov/api/v3/events/EONET_2/geojson"} },
    { geometry: {type:"Point",coordinates:[30,15]}, properties: {title:"Fire",date:"2026-12-14T02:00:00Z",link:"https://eonet.gsfc.nasa.gov/api/v3/events/EONET_3/geojson"} }
  ];
  const result = normalizeEonetFeatures(features);
  assert.equal(result.length,2);
  assert.equal(result.find(item=>item.id==="eonet-EONET_2").longitude,21);
  assert.equal(new Set(result.map(item=>item.id)).size,2);
});

test("CISA KEV records are validated and sorted newest first", () => {
  const result = normalizeKevVulnerabilities([
    {cveID:"CVE-2021-1000",dateAdded:"2021-01-01"},
    {cveID:"CVE-2026-3000",dateAdded:"2026-12-13"},
    {cveID:"bad-id",dateAdded:"2026-12-14"}
  ],20);
  assert.deepEqual(result.map(item=>item.cveID),["CVE-2026-3000","CVE-2021-1000"]);
});


test("RSS parser extracts source-labelled headlines and publication dates without accepting unsafe URLs", async () => {
  const { parseRssFeedItems } = await import("../lib/contracts.mjs");
  const xml = \`<?xml version="1.0"?><rss version="2.0"><channel>
    <item><title><![CDATA[World &amp; Markets]]></title><link>https://news.example/world</link><pubDate>Mon, 14 Dec 2026 10:00:00 GMT</pubDate></item>
    <item><title>Unsafe</title><link>javascript:alert(1)</link><pubDate>Mon, 14 Dec 2026 11:00:00 GMT</pubDate></item>
    <item><title>Old headline</title><link>http://news.example/old</link></item>
  </channel></rss>\`;
  const result = parseRssFeedItems(xml,"Publisher A",10);
  assert.equal(result.length,1);
  assert.equal(result[0].title,"World & Markets");
  assert.equal(result[0].domain,"news.example");
  assert.equal(result[0].sourceLabel,"Publisher A");
  assert.equal(result[0].publishedAt,"2026-12-14T10:00:00.000Z");
});

test("RSS parser returns empty for malformed and non-RSS content", async () => {
  const { parseRssFeedItems } = await import("../lib/contracts.mjs");
  assert.deepEqual(parseRssFeedItems("<html><body>Blocked</body></html>","Feed"),[]);
  assert.deepEqual(parseRssFeedItems("", "Feed"),[]);
});
