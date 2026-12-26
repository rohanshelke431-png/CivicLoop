import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

const pin = L.divIcon({
  html: '<span class="pin"></span>',
  className: 'mapPin',
  iconSize: [24, 30],
  iconAnchor: [12, 28],
});
export default function MapView({ items = [], select, point, onPin }) {
  const target = useRef(null),
    map = useRef(),
    group = useRef(),
    [failed, setFailed] = useState(false);
  const callback = useRef(onPin);
  callback.current = onPin;
  useEffect(() => {
    const m = L.map(target.current, { scrollWheelZoom: false }).setView(
      [18.51, 73.855],
      12,
    );
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution:
        '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
      maxZoom: 19,
    })
      .on('tileerror', () => setFailed(true))
      .addTo(m);
    map.current = m;
    group.current = L.layerGroup().addTo(m);
    m.on('click', (e) =>
      callback.current?.([+e.latlng.lat.toFixed(6), +e.latlng.lng.toFixed(6)]),
    );
    return () => m.remove();
  }, []);
  useEffect(() => {
    const m = map.current,
      g = group.current;
    g.clearLayers();
    if (onPin) {
      if (point) {
        L.marker(point, { icon: pin }).addTo(g);
        m.panTo(point);
      }
      return;
    }
    const coords = [];
    for (const i of items.filter((i) => i.lat != null && i.lng != null)) {
      const p = [i.lat, i.lng];
      coords.push(p);
      const title = document.createElement('span');
      title.textContent = i.title;
      L.marker(p, { icon: pin, title: i.title })
        .addTo(g)
        .bindTooltip(title)
        .on('click', () => select?.(i._id));
    }
    if (coords.length) m.fitBounds(coords, { maxZoom: 15, padding: [30, 30] });
  }, [items, point, onPin, select]);
  return (
    <>
      <div ref={target} className={'map ' + (onPin ? 'small' : '')} />
      {failed && (
        <p className="muted">
          Map tiles unavailable. Use the written location or retry online.
        </p>
      )}
    </>
  );
}
