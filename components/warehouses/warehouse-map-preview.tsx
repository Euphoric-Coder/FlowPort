'use client';

import { MapPin } from 'lucide-react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { StatusBadge } from '@/components/shared/status-badge';

export interface MapWarehousePin {
  id: string;
  code: string;
  name: string;
  city: string;
  country: string;
  latitude: string | null;
  longitude: string | null;
  status: string;
}

export function WarehouseMapPreview({
  warehouses,
  onSelect,
}: {
  warehouses: MapWarehousePin[];
  onSelect?: (id: string) => void;
}) {
  const pinned = warehouses
    .map((w) => {
      const lat = w.latitude !== null ? Number(w.latitude) : NaN;
      const lng = w.longitude !== null ? Number(w.longitude) : NaN;
      return { ...w, lat, lng };
    })
    .filter((w) => Number.isFinite(w.lat) && Number.isFinite(w.lng));

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <MapPin className="h-4 w-4 text-primary" />
          Stored Warehouse Coordinates
        </CardTitle>
        <CardDescription>
          {pinned.length > 0
            ? `Plotting ${pinned.length} warehouse${pinned.length === 1 ? '' : 's'} with stored latitude and longitude`
            : 'No warehouses have stored latitude and longitude coordinates yet'}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {pinned.length === 0 ? (
          <div className="flex h-40 items-center justify-center rounded-xl border border-dashed border-border/70 bg-elevated/40 px-4 text-center text-xs text-muted-foreground">
            Add optional latitude and longitude values when creating or editing a warehouse to preview its coordinates here.
          </div>
        ) : (
          <div className="space-y-3">
            <svg
              viewBox="0 0 600 220"
              className="h-48 w-full rounded-xl border border-border/60 bg-elevated/50"
              role="img"
              aria-label="Warehouse coordinates preview"
            >
              {Array.from({ length: 7 }).map((_, i) => (
                <line
                  key={`v${i}`}
                  x1={i * 100}
                  y1={0}
                  x2={i * 100}
                  y2={220}
                  stroke="hsl(var(--border))"
                  strokeDasharray="3 6"
                />
              ))}
              {Array.from({ length: 4 }).map((_, i) => (
                <line
                  key={`h${i}`}
                  x1={0}
                  y1={i * 55 + 27.5}
                  x2={600}
                  y2={i * 55 + 27.5}
                  stroke="hsl(var(--border))"
                  strokeDasharray="3 6"
                />
              ))}
              {pinned.map((w) => {
                // Equirectangular projection from [-180..180, -90..90] into [40..560, 190..30]
                const x = 40 + ((w.lng + 180) / 360) * 520;
                const y = 190 - ((w.lat + 90) / 180) * 160;
                const fill =
                  w.status === 'ACTIVE'
                    ? 'hsl(160 84% 39%)'
                    : w.status === 'MAINTENANCE'
                    ? 'hsl(38 92% 50%)'
                    : 'hsl(215 16% 47%)';
                return (
                  <g
                    key={w.id}
                    className={onSelect ? 'cursor-pointer' : undefined}
                    onClick={() => onSelect?.(w.id)}
                  >
                    <circle cx={x} cy={y} r="12" fill={fill} fillOpacity="0.18" />
                    <circle
                      cx={x}
                      cy={y}
                      r="5.5"
                      fill={fill}
                      stroke="hsl(var(--card))"
                      strokeWidth="2"
                    />
                    <text
                      x={x}
                      y={y - 10}
                      textAnchor="middle"
                      fontSize="10"
                      fontWeight="600"
                      fill="hsl(var(--foreground))"
                    >
                      {w.code}
                    </text>
                  </g>
                );
              })}
            </svg>
            <div className="flex flex-wrap gap-2">
              {pinned.map((w) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => onSelect?.(w.id)}
                  className="inline-flex items-center gap-2 rounded-lg border border-border/60 bg-elevated px-2.5 py-1 text-xs hover:bg-accent"
                >
                  <span className="font-medium">{w.code}</span>
                  <span className="text-muted-foreground">
                    {w.city} ({w.lat.toFixed(2)}, {w.lng.toFixed(2)})
                  </span>
                  <StatusBadge status={w.status} className="py-0 text-[10px]" />
                </button>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
