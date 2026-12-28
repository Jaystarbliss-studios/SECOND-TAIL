import React, { useEffect, useMemo, useState } from 'react';
import { Check, ExternalLink, Layers, Search, Sun, X } from 'lucide-react';
import {
  LOCAL_AMBIENTCG_MATERIALS,
  LOCAL_POLYHAVEN_HDRIS,
} from '../assets/AssetRegistry';
import type { TrackSurfaceTarget } from '../environment/TrackBuilder';

interface AmbientCGCatalogEntry {
  id: string;
  type: 'material' | 'terrain' | 'hdri' | '3d-model';
  title: string;
  pageUrl: string;
  tags: string[];
  maps: string[];
}

interface AssetBrowserModalProps {
  activeAsphaltId: string | null;
  activeApronId: string | null;
  activeTerrainId: string | null;
  activeConcreteId: string | null;
  activeHdriId: string | null;
  onApplySurface: (target: TrackSurfaceTarget, materialId: string | null) => void;
  onApplyHDRI: (hdriId: string | null) => void;
  onClose: () => void;
}

type BrowserTab = 'installed' | 'catalog';
type CatalogTypeFilter = 'all' | 'material' | 'terrain' | 'hdri' | '3d-model';

const PAGE_SIZE = 36;
let cachedCatalog: AmbientCGCatalogEntry[] | null = null;

function formatCatalogTypeBadge(type: AmbientCGCatalogEntry['type']): string {
  switch (type) {
    case 'material':
      return 'MAT';
    case 'terrain':
      return 'TERR';
    case 'hdri':
      return 'HDRI';
    case '3d-model':
      return '3D';
  }
}

export const AssetBrowserModal: React.FC<AssetBrowserModalProps> = ({
  activeAsphaltId,
  activeApronId,
  activeTerrainId,
  activeConcreteId,
  activeHdriId,
  onApplySurface,
  onApplyHDRI,
  onClose,
}) => {
  const [tab, setTab] = useState<BrowserTab>('installed');
  const [catalog, setCatalog] = useState<AmbientCGCatalogEntry[]>(cachedCatalog ?? []);
  const [catalogLoading, setCatalogLoading] = useState(cachedCatalog === null);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<CatalogTypeFilter>('all');
  const [page, setPage] = useState(0);

  useEffect(() => {
    if (cachedCatalog) {
      setCatalog(cachedCatalog);
      setCatalogLoading(false);
      return;
    }

    let cancelled = false;
    fetch('/assets/catalog/ambientcg-library.json')
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<{ assets?: AmbientCGCatalogEntry[] }>;
      })
      .then((data) => {
        if (cancelled) return;
        const list = Array.isArray(data.assets) ? data.assets : [];
        cachedCatalog = list;
        setCatalog(list);
        setCatalogLoading(false);
      })
      .catch((err) => {
        if (cancelled) return;
        setCatalogError(err instanceof Error ? err.message : 'Failed to load catalogue');
        setCatalogLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const installedIds = useMemo(
    () => new Set(LOCAL_AMBIENTCG_MATERIALS.map((m) => m.id)),
    [],
  );

  const filteredCatalog = useMemo(() => {
    const q = query.trim().toLowerCase();
    return catalog.filter((item) => {
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (!q) return true;
      return (
        item.id.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [catalog, query, typeFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredCatalog.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageItems = filteredCatalog.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center p-4 md:p-6 pointer-events-auto"
      style={{ backgroundColor: 'rgba(5, 7, 11, 0.58)' }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Track Surfaces and Sky Assets"
        className="w-full max-w-4xl h-[86vh] flex flex-col rounded-xl border border-white/12 shadow-2xl overflow-hidden"
        style={{ backgroundColor: 'rgba(13, 16, 22, 0.97)' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 px-5 py-4 border-b border-white/10">
          <div>
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-red-500" aria-hidden="true" />
              <h2 className="font-display font-bold text-xl text-white tracking-wide">
                Track Surfaces &amp; Sky Environments
              </h2>
            </div>
            <p className="text-xs text-neutral-400 mt-1">
              18 extracted local ambientCG PBR sets, 5 Poly Haven 2K HDRIs, and searchable 1,000-entry ambientCG index.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Surface and Sky Browser"
            className="p-1.5 rounded-lg text-neutral-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="px-5 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex p-1 rounded-lg bg-neutral-900 border border-white/10 gap-1">
            <button
              type="button"
              onClick={() => setTab('installed')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                tab === 'installed' ? 'bg-red-600 text-white' : 'text-neutral-300 hover:text-white'
              }`}
            >
              Installed Local Sets (18 PBR + 5 HDRI)
            </button>
            <button
              type="button"
              onClick={() => setTab('catalog')}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                tab === 'catalog' ? 'bg-red-600 text-white' : 'text-neutral-300 hover:text-white'
              }`}
            >
              ambientCG Catalogue ({catalog.length || 1000})
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              onApplySurface('asphalt', null);
              onApplySurface('apron', null);
              onApplySurface('terrain', null);
              onApplySurface('concrete', null);
            }}
            className="px-3 py-1.5 text-xs font-semibold rounded-lg bg-neutral-800 hover:bg-neutral-700 text-neutral-200 border border-white/10 cursor-pointer"
          >
            Reset Surfaces to Procedural
          </button>
        </div>

        {tab === 'installed' ? (
          <div className="flex-1 overflow-y-auto px-5 py-4 space-y-6">
            <section>
              <div className="flex items-center justify-between gap-2 mb-2.5">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-300 flex items-center gap-1.5">
                  <Sun className="w-4 h-4 text-amber-400" aria-hidden="true" />
                  Poly Haven 2K HDRI Lighting (PMREM)
                </h3>
                <button
                  type="button"
                  onClick={() => onApplyHDRI(null)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded-md border cursor-pointer ${
                    activeHdriId === null
                      ? 'bg-neutral-100 text-neutral-950 border-white'
                      : 'bg-neutral-900 text-neutral-300 border-white/10 hover:text-white'
                  }`}
                >
                  Room Studio Fallback
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {LOCAL_POLYHAVEN_HDRIS.map((hdri) => {
                  const isActive = activeHdriId === hdri.id;
                  return (
                    <button
                      key={hdri.id}
                      type="button"
                      onClick={() => onApplyHDRI(hdri.id)}
                      className={`p-3 rounded-lg border text-left transition-colors cursor-pointer ${
                        isActive
                          ? 'bg-red-950/35 border-red-500/70'
                          : 'bg-neutral-900/80 border-white/10 hover:border-white/25'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-xs text-white truncate">{hdri.title}</span>
                        {isActive && <Check className="w-3.5 h-3.5 text-red-400 shrink-0" />}
                      </div>
                      <div className="text-[11px] text-neutral-400 mt-1">
                        {hdri.resolution.toUpperCase()} Equirectangular · {hdri.mood} · {hdri.licence}
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>

            <section>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-neutral-300 mb-2.5">
                Extracted Local PBR Surface Sets (1K JPG Maps)
              </h3>
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {LOCAL_AMBIENTCG_MATERIALS.map((mat) => {
                  const isRoad = activeAsphaltId === mat.id;
                  const isApron = activeApronId === mat.id;
                  const isTerrain = activeTerrainId === mat.id;
                  const isConcrete = activeConcreteId === mat.id;

                  return (
                    <div
                      key={mat.id}
                      className="rounded-lg border border-white/10 bg-neutral-900/85 overflow-hidden flex flex-col"
                    >
                      <div className="flex items-center gap-3 p-3">
                        <img
                          src={mat.previewUrl}
                          alt={mat.title}
                          loading="lazy"
                          className="w-14 h-14 rounded-md object-cover bg-neutral-800 shrink-0 border border-white/10"
                        />
                        <div className="min-w-0">
                          <div className="font-semibold text-xs text-white truncate">{mat.title}</div>
                          <div className="text-[11px] text-neutral-400 capitalize">
                            {mat.category} · {mat.aoUrl ? 'Color · Norm · Rough · AO' : 'Color · Norm · Rough (No AO)'}
                          </div>
                          <div className="text-[10px] text-neutral-500 mt-0.5">{mat.licence}</div>
                        </div>
                      </div>
                      <div className="px-3 pb-3 pt-1 grid grid-cols-4 gap-1 text-[11px] font-semibold">
                        <button
                          type="button"
                          onClick={() => onApplySurface('asphalt', mat.id)}
                          className={`py-1 rounded cursor-pointer transition-colors ${
                            isRoad ? 'bg-red-600 text-white' : 'bg-white/5 hover:bg-white/10 text-neutral-300'
                          }`}
                        >
                          Road
                        </button>
                        <button
                          type="button"
                          onClick={() => onApplySurface('apron', mat.id)}
                          className={`py-1 rounded cursor-pointer transition-colors ${
                            isApron ? 'bg-red-600 text-white' : 'bg-white/5 hover:bg-white/10 text-neutral-300'
                          }`}
                        >
                          Apron
                        </button>
                        <button
                          type="button"
                          onClick={() => onApplySurface('terrain', mat.id)}
                          className={`py-1 rounded cursor-pointer transition-colors ${
                            isTerrain ? 'bg-red-600 text-white' : 'bg-white/5 hover:bg-white/10 text-neutral-300'
                          }`}
                        >
                          Terrain
                        </button>
                        <button
                          type="button"
                          onClick={() => onApplySurface('concrete', mat.id)}
                          className={`py-1 rounded cursor-pointer transition-colors ${
                            isConcrete ? 'bg-red-600 text-white' : 'bg-white/5 hover:bg-white/10 text-neutral-300'
                          }`}
                        >
                          Wall
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>
        ) : (
          <div className="flex-1 flex flex-col overflow-hidden">
            <div className="px-5 py-3 border-b border-white/10 flex flex-wrap items-center gap-2.5">
              <div className="relative flex-1 min-w-[220px]">
                <Search
                  className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setPage(0);
                  }}
                  placeholder="Search 1,000 ambientCG entries by id, title, or tag..."
                  aria-label="Search ambientCG catalogue"
                  className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg bg-neutral-900 border border-white/10 text-neutral-100 placeholder:text-neutral-500 focus:outline-none focus:border-red-500"
                />
              </div>

              <div className="flex flex-wrap gap-1">
                {(
                  [
                    ['all', 'All Types'],
                    ['material', 'Material'],
                    ['terrain', 'Terrain'],
                    ['hdri', 'HDRI'],
                    ['3d-model', '3D Model'],
                  ] as Array<[CatalogTypeFilter, string]>
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => {
                      setTypeFilter(key);
                      setPage(0);
                    }}
                    className={`px-2.5 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                      typeFilter === key
                        ? 'bg-red-600 text-white'
                        : 'bg-neutral-900 text-neutral-300 border border-white/10 hover:text-white'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-3">
              {catalogLoading && (
                <div className="py-12 text-center text-sm text-neutral-400">
                  Loading ambientCG metadata index...
                </div>
              )}
              {catalogError && (
                <div className="py-12 text-center text-sm text-red-400">
                  Failed to load metadata index: {catalogError}
                </div>
              )}
              {!catalogLoading && !catalogError && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {pageItems.map((item) => {
                    const isLocal = installedIds.has(item.id);
                    return (
                      <div
                        key={item.id}
                        className="p-3 rounded-lg border border-white/10 bg-neutral-900/75 flex flex-col justify-between gap-2"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-xs text-white truncate">{item.title}</span>
                            <span className="px-1.5 py-0.5 text-[10px] font-semibold uppercase rounded bg-white/10 text-neutral-300 shrink-0">
                              {formatCatalogTypeBadge(item.type)}
                            </span>
                          </div>
                          <div className="text-[11px] text-neutral-400 mt-1 truncate">
                            {item.id} · {item.maps.slice(0, 4).join(', ')}
                          </div>
                        </div>
                        <div className="flex items-center justify-between gap-2 pt-1">
                          {isLocal ? (
                            <button
                              type="button"
                              onClick={() => onApplySurface('asphalt', item.id)}
                              className="px-2 py-1 text-[11px] font-semibold rounded bg-emerald-600/20 text-emerald-300 border border-emerald-500/30 hover:bg-emerald-600/30 cursor-pointer"
                            >
                              Apply to Road
                            </button>
                          ) : (
                            <span className="text-[10px] text-neutral-500">Metadata indexed</span>
                          )}
                          <a
                            href={item.pageUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] text-neutral-300 hover:text-white"
                          >
                            ambientCG <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="px-5 py-3 border-t border-white/10 flex items-center justify-between text-xs text-neutral-400">
              <span>{filteredCatalog.length} matches</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={safePage === 0}
                  onClick={() => setPage((p) => Math.max(0, p - 1))}
                  className="px-2.5 py-1 rounded bg-neutral-800 disabled:opacity-40 text-white cursor-pointer"
                >
                  Prev
                </button>
                <span className="tabular-nums">
                  Page {safePage + 1} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage + 1 >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                  className="px-2.5 py-1 rounded bg-neutral-800 disabled:opacity-40 text-white cursor-pointer"
                >
                  Next
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
