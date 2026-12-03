import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, VolumeX, X } from 'lucide-react';
import {
  AdCampaign,
  AdNetworkSettings,
  AdPlacement,
  AdPlacementSlotKey,
} from '../types';
import { STARTER_AD_PLACEMENTS } from '../utils/adminDefaults';

interface AdSlotProps {
  slotKey: AdPlacementSlotKey;
  placements: AdPlacement[];
  campaigns: AdCampaign[];
  adNetworkSettings?: AdNetworkSettings | null;
  className?: string;
}

function getTodayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

function getViewportBucket(): 'desktop' | 'tablet' | 'mobile' {
  if (typeof window === 'undefined') return 'desktop';
  const w = window.innerWidth;
  if (w < 768) return 'mobile';
  if (w < 1024) return 'tablet';
  return 'desktop';
}

export const AdSlot: React.FC<AdSlotProps> = ({
  slotKey,
  placements,
  campaigns,
  adNetworkSettings,
  className = '',
}) => {
  const [viewport, setViewport] = useState<'desktop' | 'tablet' | 'mobile'>(() =>
    getViewportBucket()
  );
  const [dismissed, setDismissed] = useState(false);
  const [popupReady, setPopupReady] = useState(slotKey !== 'popup_overlay');
  const [muted, setMuted] = useState(true);
  const [rotationIdx, setRotationIdx] = useState(0);
  const impressionTrackedRef = useRef<Set<string>>(new Set());
  const slotContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onResize = () => setViewport(getViewportBucket());
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const placement = useMemo(() => {
    const found = placements.find((p) => p.slotKey === slotKey);
    if (found) return found;
    return STARTER_AD_PLACEMENTS.find((p) => p.slotKey === slotKey) as AdPlacement | undefined;
  }, [placements, slotKey]);

  const activeCreatives = useMemo(() => {
    if (!placement || placement.enabled === false) return [];
    if (placement.deviceTarget === 'desktop' && viewport === 'mobile') return [];
    if (placement.deviceTarget === 'mobile' && viewport !== 'mobile') return [];

    const today = getTodayIso();
    const eligible = campaigns.filter((c) => {
      if (c.slotKey !== slotKey) return false;
      if (c.status !== 'active') return false;
      if (c.startDate && c.startDate > today) return false;
      if (c.endDate && c.endDate < today) return false;
      if (c.pricingModel === 'cpm' && c.targetImpressions && c.impressions >= c.targetImpressions) {
        return false;
      }
      if (Array.isArray(c.deviceVisibility) && c.deviceVisibility.length > 0) {
        if (!c.deviceVisibility.includes(viewport)) return false;
      }
      return Boolean(c.mediaUrl && c.targetUrl);
    });

    if (eligible.length <= 1) return eligible;
    // Weighted or equal rotation slice
    if (placement.rotationMode === 'weighted') {
      const expanded: AdCampaign[] = [];
      for (const c of eligible) {
        const w = Math.max(1, Math.min(5, c.weight || 1));
        for (let i = 0; i < w; i++) expanded.push(c);
      }
      return expanded.slice(0, placement.maxAdsRotating * 3);
    }
    return eligible.slice(0, placement.maxAdsRotating || 3);
  }, [placement, campaigns, slotKey, viewport]);

  const selectedCreative =
    activeCreatives.length > 0 ? activeCreatives[rotationIdx % activeCreatives.length] : null;

  // Pop-up delay & frequency capping
  useEffect(() => {
    if (slotKey !== 'popup_overlay' || !selectedCreative) return;
    const freqHrs = placement?.popupFrequencyHours ?? 24;
    const storageKey = `cottage_popup_ad_${selectedCreative.id}`;
    try {
      const lastShown = Number(localStorage.getItem(storageKey) || 0);
      if (lastShown && Date.now() - lastShown < freqHrs * 3600_000) {
        setDismissed(true);
        return;
      }
    } catch {
      // ignore storage errors
    }
    const delayMs = Math.max(2, placement?.popupDelaySeconds ?? 8) * 1000;
    const t = window.setTimeout(() => {
      setPopupReady(true);
      try {
        localStorage.setItem(storageKey, String(Date.now()));
      } catch {
        // ignore
      }
    }, delayMs);
    return () => window.clearTimeout(t);
  }, [slotKey, selectedCreative?.id, placement?.popupDelaySeconds, placement?.popupFrequencyHours]);

  // Subtle auto-rotation for multi-ad slots every 15s
  useEffect(() => {
    if (activeCreatives.length <= 1) return;
    const timer = window.setInterval(() => {
      setRotationIdx((prev) => prev + 1);
    }, 15000);
    return () => window.clearInterval(timer);
  }, [activeCreatives.length]);

  // Track real visible impression via IntersectionObserver
  useEffect(() => {
    if (!selectedCreative || dismissed || !popupReady || !slotContainerRef.current) return;
    const id = selectedCreative.id;
    if (impressionTrackedRef.current.has(id)) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          impressionTrackedRef.current.add(id);
          fetch('/api/ads/track', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ campaignId: id, eventType: 'impression' }),
          }).catch(() => {});
          observer.disconnect();
        }
      },
      { threshold: 0.45 }
    );
    observer.observe(slotContainerRef.current);
    return () => observer.disconnect();
  }, [selectedCreative?.id, dismissed, popupReady]);

  const handleTrackClick = () => {
    if (!selectedCreative) return;
    fetch('/api/ads/track', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ campaignId: selectedCreative.id, eventType: 'click' }),
    }).catch(() => {});
  };

  // AdSense fallback only when explicitly enabled & approved in Admin
  if (!selectedCreative) {
    if (
      placement?.enabled &&
      adNetworkSettings?.adsenseEnabled &&
      adNetworkSettings.adsenseApprovalStatus === 'approved' &&
      adNetworkSettings.adsenseClientId &&
      slotKey !== 'popup_overlay' &&
      slotKey !== 'floating_corner'
    ) {
      return (
        <div
          className={`rounded-2xl border border-stone-200/70 dark:border-stone-800 bg-white/75 dark:bg-[#261B18]/75 px-3 py-2 text-center text-[11px] text-stone-400 ${className}`}
        >
          <span>Sponsored · AdSense Unit ({adNetworkSettings.adsenseClientId})</span>
        </div>
      );
    }
    return null;
  }

  if (dismissed || !popupReady) return null;

  const fitClass = placement?.imageFit === 'contain' ? 'object-contain' : 'object-cover';

  if (slotKey === 'popup_overlay') {
    return (
      <div
        role="dialog"
        aria-label="Sponsored spotlight"
        className="fixed inset-0 z-50 bg-[#1A1210]/60 backdrop-blur-xs flex items-center justify-center p-4"
        onClick={() => setDismissed(true)}
      >
        <div
          ref={slotContainerRef}
          className="relative max-w-lg w-full rounded-3xl overflow-hidden bg-white dark:bg-[#261B18] border border-stone-200 dark:border-stone-700 shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center justify-between px-4 py-2.5 border-b border-stone-100 dark:border-stone-800 text-xs">
            <span className="font-bold uppercase tracking-wider text-stone-400">Sponsored</span>
            <button
              type="button"
              onClick={() => setDismissed(true)}
              aria-label="Close sponsored spotlight"
              className="p-1.5 rounded-lg hover:bg-stone-100 dark:hover:bg-stone-800 text-stone-500 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <a
            href={selectedCreative.targetUrl}
            target={selectedCreative.openInNewTab ? '_blank' : '_self'}
            rel="noopener noreferrer sponsored"
            onClick={handleTrackClick}
            className="block"
          >
            <img
              src={selectedCreative.mediaUrl}
              alt={selectedCreative.title}
              className={`w-full max-h-72 ${fitClass} bg-stone-100`}
            />
            <div className="p-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-[#2A1C19] dark:text-white">
                  {selectedCreative.title}
                </div>
                {selectedCreative.headline && (
                  <div className="text-xs text-stone-500 mt-0.5">{selectedCreative.headline}</div>
                )}
              </div>
              <span className="px-3.5 py-2 rounded-xl bg-[#B43E46] text-white text-xs font-bold shrink-0">
                {selectedCreative.ctaLabel || 'Learn More'}
              </span>
            </div>
          </a>
        </div>
      </div>
    );
  }

  if (slotKey === 'floating_corner') {
    return (
      <div
        ref={slotContainerRef}
        className="fixed bottom-4 right-4 z-40 max-w-xs w-full rounded-2xl overflow-hidden bg-white dark:bg-[#261B18] border border-[#B43E46]/20 shadow-xl hidden md:block"
      >
        <div className="flex items-center justify-between px-3 py-1 bg-[#FBF8F5] dark:bg-stone-800/80 text-[10px] font-bold uppercase tracking-wider text-stone-400">
          <span>Sponsored</span>
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Dismiss floating ad"
            className="p-0.5 hover:text-stone-700 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
        <a
          href={selectedCreative.targetUrl}
          target={selectedCreative.openInNewTab ? '_blank' : '_self'}
          rel="noopener noreferrer sponsored"
          onClick={handleTrackClick}
          className="flex items-center gap-3 p-2.5"
        >
          <img
            src={selectedCreative.mediaUrl}
            alt={selectedCreative.title}
            className={`w-16 h-14 rounded-xl shrink-0 ${fitClass} bg-stone-100`}
          />
          <div className="min-w-0">
            <div className="text-xs font-bold text-[#2A1C19] dark:text-white truncate">
              {selectedCreative.title}
            </div>
            <div className="text-[11px] text-[#B43E46] font-semibold mt-0.5">
              {selectedCreative.ctaLabel || 'Visit Sponsor →'}
            </div>
          </div>
        </a>
      </div>
    );
  }

  return (
    <div
      ref={slotContainerRef}
      className={`rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-white/95 dark:bg-[#261B18] overflow-hidden shadow-xs ${className}`}
    >
      <div className="flex items-center justify-between px-3 py-1 border-b border-stone-100 dark:border-stone-800 text-[10px] font-semibold uppercase tracking-wider text-stone-400">
        <span>Sponsored · {selectedCreative.companyName}</span>
        {slotKey.startsWith('mobile_') && (
          <button
            type="button"
            onClick={() => setDismissed(true)}
            aria-label="Close banner"
            className="p-0.5 hover:text-stone-600 cursor-pointer"
          >
            <X className="w-3 h-3" />
          </button>
        )}
      </div>

      {selectedCreative.mediaType === 'video' ? (
        <div className="relative">
          <a
            href={selectedCreative.targetUrl}
            target={selectedCreative.openInNewTab ? '_blank' : '_self'}
            rel="noopener noreferrer sponsored"
            onClick={handleTrackClick}
            className="block"
          >
            <video
              src={selectedCreative.mediaUrl}
              autoPlay
              loop
              muted={muted}
              playsInline
              className="w-full max-h-56 object-cover bg-[#1A1210]"
            />
          </a>
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            aria-label={muted ? 'Unmute video ad' : 'Mute video ad'}
            className="absolute bottom-2.5 right-2.5 p-1.5 rounded-lg bg-black/60 text-white hover:bg-black/80 cursor-pointer"
          >
            {muted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
        </div>
      ) : (
        <a
          href={selectedCreative.targetUrl}
          target={selectedCreative.openInNewTab ? '_blank' : '_self'}
          rel="noopener noreferrer sponsored"
          onClick={handleTrackClick}
          className="block group"
        >
          <img
            src={selectedCreative.mediaUrl}
            alt={selectedCreative.title}
            className={`w-full ${
              slotKey === 'top_header_banner' || slotKey === 'bottom_footer'
                ? 'max-h-24'
                : slotKey.startsWith('mobile_')
                ? 'max-h-20'
                : 'max-h-56'
            } ${fitClass} bg-[#FBF8F5] dark:bg-[#1A1210]`}
          />
          {selectedCreative.headline && (
            <div className="px-3.5 py-2 flex items-center justify-between gap-3 border-t border-stone-100 dark:border-stone-800">
              <span className="text-xs font-medium text-stone-700 dark:text-stone-200 truncate">
                {selectedCreative.headline}
              </span>
              <span className="text-xs font-bold text-[#B43E46] group-hover:underline shrink-0">
                {selectedCreative.ctaLabel || 'Visit'}
              </span>
            </div>
          )}
        </a>
      )}
    </div>
  );
};
