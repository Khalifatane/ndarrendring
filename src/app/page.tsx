"use client";

import bbox from "@turf/bbox";
import { useEffect, useRef, useState } from "react";
import { Map, Popup, setWorkerUrl } from "maplibre-gl";

setWorkerUrl(
  new URL("maplibre-gl/dist/maplibre-gl-worker.mjs", import.meta.url).toString(),
);

export default function Home() {
  const mapContainer = useRef<HTMLDivElement>(null);
  const [dataError, setDataError] = useState<string | null>(null);

  useEffect(() => {
    if (!mapContainer.current) return;

    const controller = new AbortController();
    const map = new Map({
      container: mapContainer.current,
      style: "https://tiles.openfreemap.org/styles/liberty",
      center: [-16.5, 16.03],
      zoom: 13,
    });
    let popup: Popup | null = null;

    map.once("load", async () => {
      try {
        const [boundaryResponse, placesResponse] = await Promise.all([
          fetch("/data/saint-louis-boundary.geojson", {
            signal: controller.signal,
          }),
          fetch("/data/saint-louis-places.geojson", {
            signal: controller.signal,
          }),
        ]);
        for (const response of [boundaryResponse, placesResponse]) {
          if (!response.ok) {
            throw new Error(
              `${response.url} returned status ${response.status}`,
            );
          }
        }

        const [boundary, places] = await Promise.all([
          boundaryResponse.json(),
          placesResponse.json(),
        ]);
        const [west, south, east, north] = bbox(boundary);
        const bounds: [[number, number], [number, number]] = [
          [west, south],
          [east, north],
        ];

        map.setMaxBounds(bounds);
        map.addSource("town-boundary", {
          type: "geojson",
          data: boundary,
          attribution: "© OpenStreetMap contributors (ODbL)",
        });
        map.addLayer({
          id: "town-fill",
          type: "fill",
          source: "town-boundary",
          paint: {
            "fill-color": "#008D4C",
            "fill-opacity": 0.08,
          },
        });
        map.addLayer({
          id: "town-outline",
          type: "line",
          source: "town-boundary",
          paint: {
            "line-color": "#008D4C",
            "line-width": 2,
          },
        });
        map.addSource("town-places", {
          type: "geojson",
          data: places,
          attribution: "© OpenStreetMap contributors (ODbL)",
        });
        map.addLayer({
          id: "town-places",
          type: "circle",
          source: "town-places",
          paint: {
            "circle-radius": 5,
            "circle-color": "#dc4c3f",
            "circle-stroke-width": 1.5,
            "circle-stroke-color": "#ffffff",
          },
        });

        map.on("click", "town-places", (event) => {
          const properties = event.features?.[0]?.properties;
          if (!properties) return;

          const name =
            typeof properties.name === "string" && properties.name.trim()
              ? properties.name
              : typeof properties.tourism === "string"
                ? properties.tourism.replace(/_/g, " ")
                : typeof properties.amenity === "string"
                  ? properties.amenity.split(";")[0].replace(/_/g, " ")
                  : "Saint-Louis place";

          popup?.remove();
          popup = new Popup()
            .setLngLat(event.lngLat)
            .setText(name)
            .addTo(map);
        });
        map.on("mouseenter", "town-places", () => {
          map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", "town-places", () => {
          map.getCanvas().style.cursor = "";
        });

        map.fitBounds(bounds, { padding: 40 });
      } catch (error) {
        if (controller.signal.aborted) return;
        setDataError(
          error instanceof Error
            ? `Could not load Saint-Louis map data: ${error.message}`
            : "Could not load Saint-Louis map data.",
        );
      }
    });

    return () => {
      popup?.remove();
      controller.abort();
      map.remove();
    };
  }, []);

  return (
    <main className="h-dvh w-full">
      <div ref={mapContainer} className="h-full w-full" aria-label="World map" />
      {dataError && (
        <p
          role="alert"
          className="absolute left-4 top-4 rounded-md bg-white px-4 py-3 text-sm text-red-700 shadow"
        >
          {dataError}
        </p>
      )}
    </main>
  );
}
