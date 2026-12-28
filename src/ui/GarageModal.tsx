import React, { useMemo, useState } from 'react';
import { Car, Check, Search, X } from 'lucide-react';
import { ALL_VEHICLE_CATALOG, type VehicleCatalogRecord } from '../assets/vehicleCatalogData';
import type { VehicleRigMode, VehicleRole } from '../assets/glbInspector';

interface GarageModalProps {
  activeVehicleId: string;
  loadingLabel: string | null;
  onSelectVehicle: (id: string) => void;
  onClose: () => void;
}

type RoleFilter = 'all' | VehicleRole | 'rigged';

const ROLE_LABELS: Record<VehicleRole, string> = {
  hero: 'Hero',
  opponent: 'Opponent',
  traffic: 'Traffic',
  showroom: 'Showroom',
};

function rigBadge(rigMode: VehicleRigMode): { text: string; tone: string } {
  if (rigMode === 'island-4wheel-rig') {
    return {
      text: '4-Wheel Rigged',
      tone: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    };
  }
  if (rigMode === 'procedural-rig') {
    return {
      text: 'Procedural Wheel Rig',
      tone: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    };
  }
  return {
    text: 'Static Visual Shell',
    tone: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  };
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return 'Built-in';
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const GarageModal: React.FC<GarageModalProps> = ({
  activeVehicleId,
  loadingLabel,
  onSelectVehicle,
  onClose,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<RoleFilter>('all');

  const counts = useMemo(() => {
    const byRole = { hero: 0, opponent: 0, traffic: 0, showroom: 0, rigged: 0 };
    for (const v of ALL_VEHICLE_CATALOG) {
      byRole[v.role]++;
      if (v.rigMode !== 'static-shell') byRole.rigged++;
    }
    return byRole;
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_VEHICLE_CATALOG.filter((v: VehicleCatalogRecord) => {
      if (filter === 'rigged' && v.rigMode === 'static-shell') return false;
      if (filter !== 'all' && filter !== 'rigged' && v.role !== filter) return false;
      if (!q) return true;
      return (
        v.label.toLowerCase().includes(q) ||
        v.category.toLowerCase().includes(q) ||
        v.role.toLowerCase().includes(q) ||
        v.slug.toLowerCase().includes(q)
      );
    });
  }, [filter, query]);

  return (
    <div
      className="fixed inset-0 z-40 flex items-stretch justify-end p-4 md:p-6 pointer-events-auto"
      style={{ backgroundColor: 'rgba(5, 7, 11, 0.45)' }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Vehicle Garage"
        className="w-full max-w-xl h-full flex flex-col rounded-xl border border-white/12 shadow-2xl overflow-hidden"
        style={{ backgroundColor: 'rgba(13, 16, 22, 0.96)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-white/10">
          <div>
            <div className="flex items-center gap-2">
              <Car className="w-5 h-5 text-red-500" aria-hidden="true" />
              <h2 className="font-display font-bold text-xl text-white tracking-wide">
                Vehicle Garage
              </h2>
            </div>
            <p className="text-xs text-neutral-400 mt-1">
              30 local Mint CC0 GLBs plus Procedural GT-R fallback. Selected vehicle swaps live on track.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Vehicle Garage"
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-white/10 space-y-3">
          <div className="relative">
            <Search
              className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search 31 vehicles by name, class, or role..."
              aria-label="Search vehicles"
              className="w-full pl-9 pr-3 py-2 text-xs rounded-lg bg-neutral-900 border border-white/10 text-neutral-100 placeholder:text-neutral-500 focus:outline-none focus:border-red-500"
            />
          </div>

          <div className="flex flex-wrap gap-1.5">
            {(
              [
                ['all', `All (${ALL_VEHICLE_CATALOG.length})`],
                ['rigged', `4-Wheel Rigged (${counts.rigged})`],
                ['hero', `Hero (${counts.hero})`],
                ['opponent', `Opponent (${counts.opponent})`],
                ['traffic', `Traffic (${counts.traffic})`],
                ['showroom', `Showroom (${counts.showroom})`],
              ] as Array<[RoleFilter, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setFilter(key)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                  filter === key
                    ? 'bg-red-600 text-white'
                    : 'bg-neutral-900 text-neutral-300 hover:text-white hover:bg-neutral-800 border border-white/10'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-2.5">
          {filtered.length === 0 && (
            <div className="py-12 text-center text-sm text-neutral-400">
              No vehicles match &ldquo;{query}&rdquo;.
            </div>
          )}

          {filtered.map((veh) => {
            const isActive = veh.id === activeVehicleId;
            const badge = rigBadge(veh.rigMode);
            return (
              <button
                key={veh.id}
                type="button"
                onClick={() => onSelectVehicle(veh.id)}
                className={`w-full text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                  isActive
                    ? 'bg-red-950/35 border-red-500/70'
                    : 'bg-neutral-900/80 border-white/10 hover:border-white/25 hover:bg-neutral-900'
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-display font-bold text-sm text-white tracking-wide">
                        {veh.label}
                      </span>
                      <span className="px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider rounded bg-white/10 text-neutral-200">
                        {ROLE_LABELS[veh.role]}
                      </span>
                      <span className={`px-1.5 py-0.5 text-[10px] font-semibold rounded border ${badge.tone}`}>
                        {badge.text}
                      </span>
                    </div>
                    <div className="text-[11px] text-neutral-400 mt-1.5 tabular-nums flex flex-wrap gap-x-3 gap-y-0.5">
                      <span>Class: {veh.category}</span>
                      <span>
                        {veh.dimensionsMeters.length.toFixed(2)} &times; {veh.dimensionsMeters.width.toFixed(2)} &times;{' '}
                        {veh.dimensionsMeters.height.toFixed(2)} m
                      </span>
                      <span>{formatBytes(veh.bytes)}</span>
                      <span>{veh.licence}</span>
                    </div>
                  </div>
                  <div className="shrink-0">
                    {isActive ? (
                      <span className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold rounded bg-red-600 text-white">
                        <Check className="w-3.5 h-3.5" /> Active
                      </span>
                    ) : (
                      <span className="inline-block px-2 py-1 text-[11px] font-semibold rounded bg-white/5 text-neutral-300">
                        Select
                      </span>
                    )}
                  </div>
                </div>
              </button>
            );
          })}
        </div>

        <div className="px-5 py-3 border-t border-white/10 flex items-center justify-between gap-3 text-xs text-neutral-400">
          <span className="truncate">{loadingLabel ?? `${filtered.length} vehicles shown`}</span>
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-neutral-800 hover:bg-neutral-700 text-white font-semibold cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
