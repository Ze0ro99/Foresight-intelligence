"use client";

import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import type { FeatureCollection, Point } from "geojson";
import type { Observation } from "@/lib/contracts";

type Props = { observations: Observation[]; onSelect: (item: Observation) => void };

export default function WorldMap({ observations, onSelect }: Props) {
  const host = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<maplibregl.Map | null>(null);
  const [mapError, setMapError] = useState(false);

  useEffect(() => {
    if (!host.current) return;
    try {
      const map = new maplibregl.Map({
        container: host.current,
        center: [12, 22],
        zoom: 1.45,
        minZoom: 1,
        maxZoom: 12,
        style: {
          version: 8,
          sources: {
            osm: {
              type: "raster",
              tiles: ["https://tile.openstreetmap.org/{z}/{x}/{y}.png"],
              tileSize: 256,
              attribution: "© OpenStreetMap contributors"
            }
          },
          layers: [{ id: "osm-base", type: "raster", source: "osm", paint: { "raster-opacity": 0.62, "raster-saturation": -0.7, "raster-contrast": 0.15 } }]
        },
        attributionControl: true,
        maxTileCacheSize: 128
      });
      mapRef.current = map;
      map.addControl(new maplibregl.NavigationControl({ visualizePitch: false }), "bottom-right");
      map.on("load", () => {
        const data = toGeoJson(observations);
        map.addSource("observations", { type: "geojson", data, cluster: true, clusterMaxZoom: 6, clusterRadius: 44 });
        map.addLayer({
          id: "event-clusters", type: "circle", source: "observations", filter: ["has", "point_count"],
          paint: { "circle-color": "#35d6d0", "circle-opacity": 0.82, "circle-radius": ["step", ["get", "point_count"], 14, 10, 19, 30, 25], "circle-stroke-color": "#b7ffff", "circle-stroke-width": 1 }
        });
        map.addLayer({
          id: "event-cluster-count", type: "symbol", source: "observations", filter: ["has", "point_count"],
          layout: { "text-field": ["get", "point_count_abbreviated"], "text-size": 11 },
          paint: { "text-color": "#06111d" }
        });
        map.addLayer({
          id: "event-points", type: "circle", source: "observations", filter: ["!", ["has", "point_count"]],
          paint: {
            "circle-color": ["match", ["get", "kind"], "earthquake", "#fb7185", "hazard", "#f5b942", "#35d6d0"],
            "circle-radius": ["interpolate", ["linear"], ["zoom"], 1, 3.5, 7, 7],
            "circle-opacity": 0.9,
            "circle-stroke-width": 1.5,
            "circle-stroke-color": "#e7eef9"
          }
        });
        map.on("click", "event-points", event => {
          const id = event.features?.[0]?.properties?.id;
          const found = observations.find(item => item.id === id);
          if (found) onSelect(found);
        });
        map.on("mouseenter", "event-points", () => { map.getCanvas().style.cursor = "pointer"; });
        map.on("mouseleave", "event-points", () => { map.getCanvas().style.cursor = ""; });
      });
      map.on("error", event => {
        if (event.error) setMapError(true);
      });
      return () => { map.remove(); mapRef.current = null; };
    } catch {
      setMapError(true);
    }
  }, []);

  useEffect(() => {
    const source = mapRef.current?.getSource("observations") as maplibregl.GeoJSONSource | undefined;
    if (source) source.setData(toGeoJson(observations));
  }, [observations]);

  return (
    <div className="map-box" ref={host} role="img" aria-label="Interactive map of geolocated USGS and NASA source observations">
      {mapError && <div className="map-overlay">Interactive map unavailable in this browser. Use the source observation list alongside this map.</div>}
    </div>
  );
}

function toGeoJson(observations: Observation[]): FeatureCollection<Point> {
  return {
    type: "FeatureCollection",
    features: observations.map(item => ({
      type: "Feature",
      id: item.id,
      geometry: { type: "Point", coordinates: [item.longitude, item.latitude] },
      properties: { id: item.id, kind: item.kind, title: item.title, source: item.source }
    }))
  };
}
