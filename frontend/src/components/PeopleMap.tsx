"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster";
import "leaflet.markercluster/dist/MarkerCluster.css";
import type { Place as PlaceCount } from "@/lib/api";

type CountMarker = L.Marker & { options: L.MarkerOptions & { people: number; label: string } };

function size(n: number) {
  return Math.round(Math.min(64, 24 + Math.sqrt(n) * 3));
}

function bubble(n: number) {
  const s = size(n);
  return L.divIcon({
    html: `<div style="width:${s}px;height:${s}px;line-height:${s}px;border-radius:9999px;background:rgba(194,65,12,.85);color:#fff;font-weight:700;font-size:13px;text-align:center;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.3)">${n}</div>`,
    className: "",
    iconSize: [s, s],
  });
}

export default function PeopleMap({ places }: { places: PlaceCount[] }) {
  const el = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!el.current) return;
    // Start on Gujarat; zooming out shows India, then the world.
    const map = L.map(el.current, { center: [22.5, 71.8], zoom: 7, minZoom: 2, worldCopyJump: true });
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    const clusters = L.markerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 70,
      iconCreateFunction: (cluster) => {
        const total = (cluster.getAllChildMarkers() as CountMarker[]).reduce((s, m) => s + m.options.people, 0);
        return bubble(total);
      },
    });

    for (const p of places) {
      const label = `${p.name_gu} · ${p.name_en}`;
      const m = L.marker([p.lat!, p.lng!], { icon: bubble(p.people), people: p.people, label } as L.MarkerOptions) as CountMarker;
      m.bindTooltip(
        `<b>${label}</b><br>${p.people} people · ${p.households} households${p.approximate ? "<br><i>pin approximate</i>" : ""}`,
        { direction: "top" },
      );
      m.on("click", () => (window.location.href = `/search/?place=${encodeURIComponent(p.id)}`));
      clusters.addLayer(m);
    }

    // Hovering a group shows the total for that area and the places inside it.
    clusters.on("clustermouseover", (e: L.LeafletEvent & { layer: L.MarkerCluster }) => {
      const children = e.layer.getAllChildMarkers() as CountMarker[];
      const total = children.reduce((s, m) => s + m.options.people, 0);
      const lines = children
        .sort((a, b) => b.options.people - a.options.people)
        .slice(0, 8)
        .map((m) => `${m.options.label}: ${m.options.people}`)
        .join("<br>");
      e.layer.bindTooltip(`<b>${total} people in this area</b><br>${lines}`, { direction: "top" }).openTooltip();
    });
    clusters.on("clustermouseout", (e: L.LeafletEvent & { layer: L.MarkerCluster }) => e.layer.closeTooltip());

    map.addLayer(clusters);
    return () => {
      map.remove();
    };
  }, [places]);

  return <div ref={el} className="h-[60vh] w-full overflow-hidden rounded-xl shadow" />;
}
