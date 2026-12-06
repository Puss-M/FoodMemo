"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MapPin } from "lucide-react";
import { Modal } from "@/components/ui/Modal";

interface Poi {
  title: string;
  address: string;
  point: { lat: number; lng: number };
}

interface LocationPickerProps {
  onSelect: (location: { name: string; address: string; lat: number; lng: number }) => void;
  onClose: () => void;
}

/** Minimal shape of the Baidu Maps globals we actually touch. */
interface SearchResultSet {
  getCurrentNumPois: () => number;
  getPoi: (index: number) => Poi;
}

declare global {
  interface Window {
    BMap: {
      LocalSearch: new (
        city: string,
        options: { onSearchComplete: (results: SearchResultSet) => void },
      ) => { search: (keyword: string) => void; getStatus: () => number };
    };
    BMAP_STATUS_SUCCESS: number;
    initBaiduMap?: () => void;
  }
}

/**
 * Location picker.
 *
 * Renders inside the shared Modal primitive, so it gains Escape-to-close, a
 * focus trap and a labelled close button it did not have before.
 *
 * Behaviour is otherwise unchanged: the Baidu SDK is injected on mount and
 * removed on unmount, and typing triggers a debounced search. The callback is
 * declared before the effect that uses it and memoised, so the debounce effect
 * has honest dependencies.
 */
export default function LocationPicker({ onSelect, onClose }: LocationPickerProps) {
  const [keyword, setKeyword] = useState("");
  const [results, setResults] = useState<Poi[]>([]);
  const [loading, setLoading] = useState(false);
  const [mapLoaded, setMapLoaded] = useState(false);
  const activeSearchRef = useRef<{ getStatus: () => number } | null>(null);

  useEffect(() => {
    if (window.BMap) {
      // Already loaded by a previous open: flip the flag from a microtask so
      // this is not a synchronous setState inside the effect body.
      queueMicrotask(() => setMapLoaded(true));
      return;
    }

    const script = document.createElement("script");
    script.src = `https://api.map.baidu.com/api?v=3.0&ak=${process.env.NEXT_PUBLIC_BAIDU_MAP_AK ?? ""}&callback=initBaiduMap`;
    script.async = true;
    script.dataset.baiduMap = "true";

    window.initBaiduMap = () => setMapLoaded(true);
    document.head.appendChild(script);

    return () => {
      script.remove();
      delete window.initBaiduMap;
    };
  }, []);

  const handleSearch = useCallback(async () => {
    const term = keyword.trim();
    if (!term || !mapLoaded) return;

    setLoading(true);
    try {
      const localSearch = new window.BMap.LocalSearch("成都", {
        onSearchComplete: (result) => {
          if (localSearch.getStatus() === window.BMAP_STATUS_SUCCESS) {
            const pois: Poi[] = [];
            for (let i = 0; i < result.getCurrentNumPois(); i++) {
              pois.push(result.getPoi(i));
            }
            setResults(pois);
          } else {
            setResults([]);
          }
          setLoading(false);
        },
      });
      activeSearchRef.current = localSearch;
      localSearch.search(term);
    } catch {
      setResults([]);
      setLoading(false);
    }
  }, [keyword, mapLoaded]);

  // Debounced auto-search: 500ms after typing stops.
  useEffect(() => {
    const timer = setTimeout(() => {
      if (!keyword.trim() || !mapLoaded) {
        setResults([]);
        return;
      }
      void handleSearch();
    }, 500);
    return () => clearTimeout(timer);
  }, [keyword, mapLoaded, handleSearch]);

  function handleSelect(poi: Poi) {
    onSelect({
      name: poi.title,
      address: poi.address,
      lat: poi.point.lat,
      lng: poi.point.lng,
    });
  }

  return (
    <Modal open onClose={onClose} title="选择地点">
      <div className="p-4">
        <div className="mb-3 flex items-center gap-3">
          <MapPin className="h-5 w-5 text-orange-500" aria-hidden="true" />
          <label htmlFor="location-search" className="sr-only">
            搜索地点
          </label>
          <input
            id="location-search"
            type="text"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="搜索地点（如：西南财经大学）"
            className="flex-1 rounded-lg border border-zinc-200 px-3 py-2 text-base outline-none focus:border-orange-500"
            autoFocus
          />
          {loading && (
            <span className="text-sm text-zinc-500" role="status">
              搜索中…
            </span>
          )}
        </div>

        <div className="max-h-[55vh] overflow-y-auto">
          {!mapLoaded && <p className="py-12 text-center text-zinc-500">地图加载中…</p>}

          {mapLoaded && results.length === 0 && !loading && (
            <p className="py-12 text-center text-zinc-500">
              {keyword ? "未找到相关地点" : "请输入地点名称搜索"}
            </p>
          )}

          <div className="space-y-2">
            {results.map((poi) => (
              <button
                key={`${poi.title}-${poi.point.lat}-${poi.point.lng}`}
                type="button"
                onClick={() => handleSelect(poi)}
                className="w-full rounded-lg border border-zinc-100 p-4 text-left transition-colors hover:border-orange-200 hover:bg-orange-50"
              >
                <span className="block font-medium text-zinc-900">{poi.title}</span>
                <span className="mt-1 block text-sm text-zinc-500">{poi.address}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </Modal>
  );
}
