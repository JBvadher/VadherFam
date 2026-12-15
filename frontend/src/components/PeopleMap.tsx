"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster";
import "leaflet.markercluster/dist/MarkerCluster.css";
import type { MapPoint } from "@/lib/api";
import { PRECISION } from "@/lib/format";

type CountMarker = L.Marker & { options: L.MarkerOptions & { hh: number; people: number; label: string } };

function esc(s: string) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
}

function bubble(hh: number, people: number) {
  const s = Math.round(Math.min(70, 34 + Math.sqrt(people) * 2.6));
  return L.divIcon({
    html: `<div style="width:${s}px;height:${s}px;border-radius:9999px;background:radial-gradient(circle at 35% 30%,#d8501f,#8f1d0e);color:#fff;border:2px solid #fcc579;box-shadow:0 2px 6px rgba(0,0,0,.35);display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1.05;font-family:inherit">
      <b style="font-size:13px">${hh}</b><span style="font-size:10px;color:#f6ecd6">${people}</span></div>`,
    className: "",
    iconSize: [s, s],
  });
}

const line = (hh: number, people: number) => `<b>${hh}</b> household${hh === 1 ? "" : "s"} · <b>${people}</b> people`;

export default function PeopleMap({ points }: { points: MapPoint[] }) {
  const el = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!el.current) return;
    // Start on Gujarat; zooming out shows India, then the world.
    const map = L.map(el.current, { center: [22.5, 71.8], zoom: 7, minZoom: 2, worldCopyJump: true });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 19,
      // OpenStreetMap's tile servers refuse requests that don't say which site they come from
      referrerPolicy: "strict-origin-when-cross-origin",
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
    }).addTo(map);

    const clusters = L.markerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 60,
      spiderfyOnMaxZoom: true,
      iconCreateFunction: (cluster) => {
        const ms = cluster.getAllChildMarkers() as CountMarker[];
        return bubble(
          ms.reduce((s, m) => s + m.options.hh, 0),
          ms.reduce((s, m) => s + m.options.people, 0),
        );
      },
    });

    for (const p of points) {
      const label = p.labels.join(", ") || "—";
      const m = L.marker([p.lat, p.lng], { icon: bubble(p.households, p.people), hh: p.households, people: p.people, label } as L.MarkerOptions) as CountMarker;
      m.bindTooltip(
        `<b>${esc(label)}</b><br>${line(p.households, p.people)}${p.precision ? `<br><i>${esc(PRECISION[p.precision] ?? p.precision)}</i>` : ""}`,
        { direction: "top" },
      );
      clusters.addLayer(m);
    }

    // Hovering a group shows the total for that area and the places inside it.
    clusters.on("clustermouseover", (e: L.LeafletEvent & { layer: L.MarkerCluster }) => {
      const children = e.layer.getAllChildMarkers() as CountMarker[];
      const hh = children.reduce((s, m) => s + m.options.hh, 0);
      const people = children.reduce((s, m) => s + m.options.people, 0);
      const byLabel = new Map<string, [number, number]>();
      for (const m of children) {
        const [a, b] = byLabel.get(m.options.label) ?? [0, 0];
        byLabel.set(m.options.label, [a + m.options.hh, b + m.options.people]);
      }
      const lines = [...byLabel.entries()]
        .sort((a, b) => b[1][1] - a[1][1])
        .slice(0, 8)
        .map(([l, [a, b]]) => `${esc(l)}: ${a} · ${b}`)
        .join("<br>");
      e.layer.bindTooltip(`${line(hh, people)} in this area<br><span style="font-size:11px">${lines}</span>`, { direction: "top" }).openTooltip();
    });
    clusters.on("clustermouseout", (e: L.LeafletEvent & { layer: L.MarkerCluster }) => e.layer.closeTooltip());

    map.addLayer(clusters);
    return () => {
      map.remove();
    };
  }, [points]);

  return <div ref={el} className="h-[65vh] w-full overflow-hidden rounded-2xl border-2 border-gold-300 shadow" />;
}
