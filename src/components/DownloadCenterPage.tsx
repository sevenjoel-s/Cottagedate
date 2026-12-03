import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Globe,
  Laptop,
  Monitor,
  QrCode,
  Share2,
  ShieldCheck,
  Smartphone,
  Tablet,
} from 'lucide-react';
import { AppPlatformKey, AppRelease, AppSettings } from '../types';
import { STARTER_APP_RELEASES } from '../utils/adminDefaults';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface DownloadCenterPageProps {
  releases: AppRelease[];
  settings: AppSettings;
  onBackHome: () => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

export const DownloadCenterPage: React.FC<DownloadCenterPageProps> = ({
  releases,
  settings,
  onBackHome,
}) => {
  const { canPrompt, isInstalled, env, promptInstall } = usePWAInstall();
  const [copied, setCopied] = useState(false);
  const [installFeedback, setInstallFeedback] = useState('');
  const [downloadStats, setDownloadStats] = useState<Record<string, number>>({});
  const [activeTab, setActiveTab] = useState<'all' | 'mobile' | 'desktop' | 'web'>('all');

  useEffect(() => {
    fetch('/api/releases/stats')
      .then((r) => (r.ok ? r.json() : { stats: {} }))
      .then((d: { stats?: Record<string, number> }) => {
        if (d.stats) setDownloadStats(d.stats);
      })
      .catch(() => {});
  }, []);

  const effectiveReleases = useMemo(() => {
    const base =
      releases.length > 0
        ? releases
        : (STARTER_APP_RELEASES as AppRelease[]);
    return base.filter((r) => r.isPublished !== false);
  }, [releases]);

  const byPlatform = useMemo(() => {
    const map = new Map<AppPlatformKey, AppRelease>();
    for (const r of effectiveReleases) {
      const existing = map.get(r.platform);
      if (!existing || r.isLatest) {
        map.set(r.platform, r);
      }
    }
    return map;
  }, [effectiveReleases]);

  const officialDownloadUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/download` : '/download';

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(officialDownloadUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // ignore
    }
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({
          title: `${settings.siteName || 'COTTAGE'} — Official App Download`,
          text: 'Download COTTAGE on Android, iOS, Windows, macOS, Linux, or install instantly in your browser.',
          url: officialDownloadUrl,
        });
      } catch {
        // user cancelled share
      }
    } else {
      await handleCopyLink();
    }
  };

  const handleTriggerPWAInstall = async () => {
    if (canPrompt) {
      const outcome = await promptInstall();
      setInstallFeedback(
        outcome === 'accepted'
          ? 'COTTAGE was installed on your device!'
          : 'You can install anytime from your browser menu.'
      );
      return;
    }
    if (env.os === 'ios') {
      setInstallFeedback(
        'On iPhone & iPad: tap Share in Safari, then choose "Add to Home Screen".'
      );
    } else {
      setInstallFeedback(
        'Open browser menu (⋮ or address bar Install icon) and choose "Install COTTAGE".'
      );
    }
  };

  const recommendedPlatforms = useMemo(() => {
    switch (env.os) {
      case 'ios':
        return ['ios_appstore', 'ios_testflight'] as AppPlatformKey[];
      case 'android':
        return ['android_play', 'android_apk'] as AppPlatformKey[];
      case 'windows':
        return ['windows_exe', 'windows_msix'] as AppPlatformKey[];
      case 'macos':
        return ['macos_dmg_arm', 'macos_dmg_intel'] as AppPlatformKey[];
      case 'linux':
        return ['linux_appimage', 'linux_deb', 'linux_rpm'] as AppPlatformKey[];
      default:
        return ['chromebook_pwa'] as AppPlatformKey[];
    }
  }, [env.os]);

  const renderReleaseAction = (rel?: AppRelease) => {
    if (!rel) return null;
    const directUrl = rel.downloadUrl && rel.downloadUrl.trim();
    const externalUrl = rel.storeUrl && rel.storeUrl.trim();
    const targetUrl = directUrl || externalUrl;
    const isPwa = rel.platform === 'chromebook_pwa';

    if (isPwa) {
      return (
        <button
          type="button"
          onClick={handleTriggerPWAInstall}
          className="w-full py-2.5 px-4 rounded-xl bg-[#B43E46] text-white text-xs font-bold hover:bg-[#963138] inline-flex items-center justify-center gap-2 cursor-pointer touch-target"
        >
          <Download className="w-4 h-4" />
          {isInstalled ? 'Installed on This Device' : canPrompt ? 'Install Web App Now' : 'Install Instructions'}
        </button>
      );
    }

    if (!targetUrl) {
      return (
        <span className="inline-flex w-full items-center justify-center py-2.5 px-4 rounded-xl bg-stone-100 dark:bg-stone-800 text-stone-500 dark:text-stone-400 text-xs font-semibold border border-stone-200 dark:border-stone-700">
          Coming Soon — Awaiting Admin Release Upload
        </span>
      );
    }

    const isExternal = /^https?:\/\//i.test(targetUrl);
    return (
      <a
        href={targetUrl}
        target={isExternal ? '_blank' : undefined}
        rel={isExternal ? 'noopener noreferrer' : undefined}
        download={!isExternal ? rel.fileName || true : undefined}
        className="w-full py-2.5 px-4 rounded-xl bg-[#B43E46] text-white text-xs font-bold hover:bg-[#963138] inline-flex items-center justify-center gap-2 touch-target"
      >
        {isExternal ? <ExternalLink className="w-4 h-4" /> : <Download className="w-4 h-4" />}
        Download {rel.version}
      </a>
    );
  };

  const groups: Array<{
    key: 'mobile' | 'desktop' | 'web';
    title: string;
    subtitle: string;
    icon: React.ReactNode;
    platforms: AppPlatformKey[];
    extraNote?: string;
  }> = [
    {
      key: 'mobile',
      title: 'Android Mobile & Tablet',
      subtitle: 'Official Play Store listing or direct signed APK binary.',
      icon: <Smartphone className="w-5 h-5 text-[#B43E46]" />,
      platforms: ['android_play', 'android_apk'],
    },
    {
      key: 'mobile',
      title: 'iPhone & iPad (iOS / iPadOS)',
      subtitle: 'App Store, TestFlight beta, or instant Safari Home Screen app.',
      icon: <Tablet className="w-5 h-5 text-[#E86F52]" />,
      platforms: ['ios_appstore', 'ios_testflight'],
      extraNote:
        'iPhone & iPad never use APK files. Tap Share → Add to Home Screen in Safari anytime for instant fullscreen app mode.',
    },
    {
      key: 'desktop',
      title: 'Windows Desktop',
      subtitle: 'Windows 10 & Windows 11 installers plus Desktop PWA.',
      icon: <Monitor className="w-5 h-5 text-[#B43E46]" />,
      platforms: ['windows_exe', 'windows_msix'],
    },
    {
      key: 'desktop',
      title: 'macOS (Apple Silicon & Intel)',
      subtitle: 'Universal support for M-series Macs and Intel Macs.',
      icon: <Laptop className="w-5 h-5 text-[#B43E46]" />,
      platforms: ['macos_dmg_arm', 'macos_dmg_intel'],
    },
    {
      key: 'desktop',
      title: 'Linux Desktop',
      subtitle: 'AppImage, Debian/Ubuntu (.deb), and Fedora/RHEL (.rpm).',
      icon: <Monitor className="w-5 h-5 text-emerald-600" />,
      platforms: ['linux_appimage', 'linux_deb', 'linux_rpm'],
    },
    {
      key: 'web',
      title: 'Chromebook & Instant Web App (PWA)',
      subtitle: 'Zero-install web experience + offline support in Chrome, Edge, Safari, and Firefox.',
      icon: <Globe className="w-5 h-5 text-[#B43E46]" />,
      platforms: ['chromebook_pwa'],
    },
  ];

  const visibleGroups = groups.filter((g) => activeTab === 'all' || g.key === activeTab);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-10">
      {/* Hero Banner with Smart OS Detection + Official QR */}
      <section className="rounded-3xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-stone-800 shadow-sm p-6 sm:p-8 lg:p-10 grid lg:grid-cols-12 gap-8 items-center">
        <div className="lg:col-span-7 space-y-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[#B43E46]/10 text-[#B43E46] dark:text-[#F4A259] text-xs font-bold">
            <ShieldCheck className="w-4 h-4" />
            Official COTTAGE Multi-Device Download Center
          </div>
          <h1 className="text-2xl sm:text-4xl font-extrabold text-[#2A1C19] dark:text-white tracking-tight">
            Use COTTAGE seamlessly on every screen
          </h1>
          <p className="text-sm sm:text-base text-stone-600 dark:text-stone-300 leading-relaxed">
            Detected device: <strong className="text-[#2A1C19] dark:text-white">{env.osLabel}</strong> · Browser:{' '}
            <strong className="text-[#2A1C19] dark:text-white">{env.browserLabel}</strong>. Install the
            instant Progressive Web App now or grab verified native builds below.
          </p>

          <div className="flex flex-wrap gap-3 pt-1">
            <button
              type="button"
              onClick={handleTriggerPWAInstall}
              className="px-5 py-3 rounded-xl bg-[#B43E46] text-white text-sm font-bold hover:bg-[#963138] inline-flex items-center gap-2 cursor-pointer touch-target shadow-sm"
            >
              <Download className="w-4 h-4" />
              {isInstalled
                ? 'App Installed'
                : env.os === 'ios'
                ? 'How to Install on iPhone / iPad'
                : 'Install COTTAGE App Now'}
            </button>
            <button
              type="button"
              onClick={handleCopyLink}
              className="px-4 py-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-50 inline-flex items-center gap-2 cursor-pointer touch-target"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Link Copied' : 'Copy Download Link'}
            </button>
            <button
              type="button"
              onClick={handleShare}
              className="px-4 py-3 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-stone-800 text-sm font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-50 inline-flex items-center gap-2 cursor-pointer touch-target"
            >
              <Share2 className="w-4 h-4" />
              Share
            </button>
          </div>

          {installFeedback && (
            <div className="rounded-xl bg-[#B43E46]/10 border border-[#B43E46]/20 px-4 py-2.5 text-xs font-medium text-[#B43E46] dark:text-[#F4A259]">
              {installFeedback}
            </div>
          )}

          {recommendedPlatforms.length > 0 && (
            <div className="pt-2">
              <div className="text-xs font-bold uppercase tracking-wide text-stone-500 mb-2">
                Recommended for {env.osLabel}
              </div>
              <div className="grid sm:grid-cols-2 gap-3">
                {recommendedPlatforms.map((pk) => {
                  const rel = byPlatform.get(pk);
                  if (!rel) return null;
                  return (
                    <div
                      key={pk}
                      className="p-3.5 rounded-2xl border border-[#B43E46]/20 bg-[#FBF8F5] dark:bg-stone-800/70 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-[#2A1C19] dark:text-white">
                          {rel.platformLabel}
                        </span>
                        <span className="text-[11px] font-mono text-stone-500">v{rel.version}</span>
                      </div>
                      {renderReleaseAction(rel)}
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        {/* Official High-Resolution Scannable QR Code */}
        <div className="lg:col-span-5 flex flex-col items-center justify-center rounded-2xl bg-[#FBF8F5] dark:bg-stone-900/60 border border-stone-200 dark:border-stone-700 p-6 text-center space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-[#B43E46]">
            <QrCode className="w-4 h-4" />
            Scan on Mobile Camera
          </div>
          <div className="bg-white p-3 rounded-2xl shadow-sm border border-stone-200">
            <img
              src="/api/qr?path=/download&format=png"
              alt="Scan QR code to open COTTAGE Download Center"
              className="w-44 h-44 sm:w-48 sm:h-48 object-contain"
            />
          </div>
          <p className="text-xs text-stone-500 max-w-xs">
            Point your iPhone or Android camera at the official COTTAGE QR code to open this download page directly on mobile.
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <a
              href="/api/qr?path=/download&format=png&download=1"
              download="cottage-download-qr.png"
              className="px-3 py-2 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-50 inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Download PNG
            </a>
            <a
              href="/api/qr?path=/download&format=svg&download=1"
              download="cottage-download-qr.svg"
              className="px-3 py-2 rounded-xl bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-50 inline-flex items-center gap-1.5"
            >
              <Download className="w-3.5 h-3.5" /> Download SVG
            </a>
          </div>
        </div>
      </section>

      {/* Platform Filter Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'all', label: 'All Platforms' },
              { id: 'mobile', label: 'Mobile (Android & iOS)' },
              { id: 'desktop', label: 'Desktop (Windows, Mac, Linux)' },
              { id: 'web', label: 'Chromebook & Web PWA' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer touch-target transition-colors ${
                activeTab === tab.id
                  ? 'bg-[#B43E46] text-white'
                  : 'bg-white dark:bg-[#261B18] text-stone-600 dark:text-stone-300 border border-stone-200 dark:border-stone-700 hover:bg-stone-50'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onBackHome}
          className="text-xs font-semibold text-[#B43E46] hover:underline cursor-pointer"
        >
          ← Back to COTTAGE Home
        </button>
      </div>

      {/* Platform Cards Grid */}
      <div className="grid md:grid-cols-2 gap-6">
        {visibleGroups.map((group) => (
          <div
            key={group.title}
            className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-stone-800 p-6 space-y-4 shadow-xs"
          >
            <div className="flex items-start gap-3">
              <div className="p-2.5 rounded-xl bg-[#FBF8F5] dark:bg-stone-800 border border-stone-200 dark:border-stone-700">
                {group.icon}
              </div>
              <div>
                <h2 className="text-lg font-extrabold text-[#2A1C19] dark:text-white">
                  {group.title}
                </h2>
                <p className="text-xs text-stone-500 dark:text-stone-400">{group.subtitle}</p>
              </div>
            </div>

            {group.extraNote && (
              <div className="rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/40 px-3.5 py-2.5 text-xs text-amber-900 dark:text-amber-200">
                {group.extraNote}
              </div>
            )}

            <div className="space-y-3">
              {group.platforms.map((pk) => {
                const rel = byPlatform.get(pk);
                if (!rel) return null;
                const hits =
                  (rel.fileName ? downloadStats[rel.fileName] || 0 : 0) + (rel.downloadsCount || 0);
                return (
                  <div
                    key={rel.id}
                    className="rounded-xl border border-stone-200 dark:border-stone-700 p-4 space-y-2.5 bg-[#FBF8F5]/70 dark:bg-stone-900/40"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <div className="text-sm font-bold text-[#2A1C19] dark:text-white flex items-center gap-2">
                          {rel.platformLabel}
                          {rel.channel === 'beta' && (
                            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                              BETA
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-stone-500">
                          v{rel.version} · {rel.minOsRequirement}
                          {rel.fileSizeBytes > 0 ? ` · ${formatBytes(rel.fileSizeBytes)}` : ''}
                          {hits > 0 ? ` · ${hits} downloads` : ''}
                        </div>
                      </div>
                    </div>

                    {rel.releaseNotes && (
                      <p className="text-xs text-stone-600 dark:text-stone-300">{rel.releaseNotes}</p>
                    )}

                    {rel.sha256Checksum && (
                      <div className="text-[11px] font-mono text-stone-500 break-all bg-white dark:bg-stone-800 px-2.5 py-1.5 rounded-lg border border-stone-200 dark:border-stone-700">
                        SHA-256: {rel.sha256Checksum}
                      </div>
                    )}

                    {renderReleaseAction(rel)}
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
