import React, { useEffect, useState } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
} from '../../utils/localDataStore';
import {
  Download,
  Loader2,
  QrCode,
  RefreshCw,
  Smartphone,
  Upload,
} from 'lucide-react';
import { auth, db } from '../../firebase';
import { AppRelease } from '../../types';
import { recordAuditLog, STARTER_APP_RELEASES } from '../../utils/adminDefaults';

interface AdminReleasesPanelProps {
  actorUid: string;
  actorEmail: string;
  actorRole: string;
}

export const AdminReleasesPanel: React.FC<AdminReleasesPanelProps> = ({
  actorUid,
  actorEmail,
  actorRole,
}) => {
  const [releases, setReleases] = useState<AppRelease[]>([]);
  const [stats, setStats] = useState<Record<string, number>>({});
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [toast, setToast] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    const unsub = onSnapshot(collection(db, 'appReleases'), (snap) => {
      setReleases(snap.docs.map((d) => d.data() as AppRelease));
    });
    fetch('/api/releases/stats')
      .then((r) => (r.ok ? r.json() : { stats: {} }))
      .then((d: { stats?: Record<string, number> }) => {
        if (d.stats) setStats(d.stats);
      })
      .catch(() => {});
    return () => unsub();
  }, []);

  const seedReleases = async () => {
    for (const rel of STARTER_APP_RELEASES) {
      await setDoc(doc(db, 'appReleases', rel.id), {
        ...rel,
        uploadedBy: actorEmail,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    await recordAuditLog({
      actorUid,
      actorEmail,
      actorRole,
      action: 'SEED_APP_RELEASES',
      targetType: 'appRelease',
      targetId: 'all',
      summary: 'Initialized 12 platform entries in App & Download Management.',
    });
    setToast('All 12 platform release entries synced to Firestore.');
  };

  const updateRelease = async (rel: AppRelease, patch: Partial<AppRelease>) => {
    await setDoc(
      doc(db, 'appReleases', rel.id),
      {
        ...rel,
        ...patch,
        uploadedBy: actorEmail,
        createdAt: rel.createdAt || serverTimestamp(),
        updatedAt: serverTimestamp(),
      },
      { merge: true }
    );
    await recordAuditLog({
      actorUid,
      actorEmail,
      actorRole,
      action: 'UPDATE_APP_RELEASE',
      targetType: 'appRelease',
      targetId: rel.id,
      summary: `Updated ${rel.platformLabel} v${patch.version || rel.version}`,
    });
    setToast(`Updated ${rel.platformLabel}.`);
  };

  const handleUploadPackage = async (
    rel: AppRelease,
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadingId(rel.id);
    setErrorMsg('');
    try {
      const token = await auth.currentUser?.getIdToken();
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/admin/releases/upload', {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body: form,
      });
      const json = (await res.json()) as {
        error?: string;
        fileName?: string;
        downloadUrl?: string;
        fileSizeBytes?: number;
        sha256Checksum?: string;
      };
      if (!res.ok || !json.downloadUrl) {
        setErrorMsg(json.error || 'Package upload failed.');
        return;
      }
      await updateRelease(rel, {
        fileName: json.fileName,
        downloadUrl: json.downloadUrl,
        fileSizeBytes: json.fileSizeBytes || 0,
        sha256Checksum: json.sha256Checksum || '',
        isPublished: true,
        isLatest: true,
      });
      setToast(`Uploaded ${json.fileName} with verified SHA-256 checksum.`);
    } finally {
      setUploadingId(null);
    }
  };

  const effective =
    releases.length > 0 ? releases : (STARTER_APP_RELEASES as AppRelease[]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-xl font-extrabold text-[#2A1C19] dark:text-white flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-[#B43E46] dark:text-[#F4A259]" />
            App & Multi-Platform Download Management
          </h2>
          <p className="text-xs text-stone-600 dark:text-stone-300">
            Upload native binaries (.apk, .exe, .msix, .dmg, .pkg, .appimage, .deb, .rpm, .zip), configure Play Store / App Store / TestFlight links, and download official QR assets.
          </p>
        </div>
        <button
          type="button"
          onClick={seedReleases}
          className="px-3.5 py-2 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Sync All Platform Slots
        </button>
      </div>

      {toast && (
        <div className="rounded-xl bg-emerald-50 dark:bg-emerald-500/20 border border-emerald-200 dark:border-emerald-400/30 px-4 py-2.5 text-xs text-emerald-800 dark:text-emerald-100">
          {toast}
        </div>
      )}
      {errorMsg && (
        <div className="rounded-xl bg-rose-50 dark:bg-rose-500/20 border border-rose-200 dark:border-rose-400/30 px-4 py-2.5 text-xs text-rose-800 dark:text-rose-100">
          {errorMsg}
        </div>
      )}

      {/* Official QR Management Card */}
      <div className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-5 flex flex-col sm:flex-row items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="bg-white p-2 rounded-xl border border-stone-200 shrink-0">
            <img src="/api/qr?path=/download&format=png" alt="COTTAGE QR" className="w-20 h-20" />
          </div>
          <div className="space-y-1">
            <div className="text-sm font-bold text-[#2A1C19] dark:text-white flex items-center gap-1.5">
              <QrCode className="w-4 h-4 text-[#F4A259]" /> Official Download Center QR Code
            </div>
            <p className="text-xs text-stone-600 dark:text-stone-300">
              Links directly to <code>/download</code> with smart OS detection for mobile and desktop devices.
            </p>
          </div>
        </div>
        <div className="flex gap-2 shrink-0">
          <a
            href="/api/qr?path=/download&format=png&download=1"
            download="cottage-download-qr.png"
            className="px-3.5 py-2 rounded-xl bg-stone-100 dark:bg-white/10 hover:bg-stone-200 dark:hover:bg-white/15 text-xs font-bold text-[#2A1C19] dark:text-white inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> PNG
          </a>
          <a
            href="/api/qr?path=/download&format=svg&download=1"
            download="cottage-download-qr.svg"
            className="px-3.5 py-2 rounded-xl bg-stone-100 dark:bg-white/10 hover:bg-stone-200 dark:hover:bg-white/15 text-xs font-bold text-[#2A1C19] dark:text-white inline-flex items-center gap-1.5"
          >
            <Download className="w-3.5 h-3.5" /> SVG
          </a>
        </div>
      </div>

      {/* Platform Release Cards */}
      <div className="grid md:grid-cols-2 gap-4">
        {effective.map((rel) => {
          const isUploading = uploadingId === rel.id;
          const dlCount = (rel.fileName ? stats[rel.fileName] || 0 : 0) + (rel.downloadsCount || 0);
          const isStoreOnly =
            rel.platform === 'android_play' ||
            rel.platform === 'ios_appstore' ||
            rel.platform === 'ios_testflight' ||
            rel.platform === 'chromebook_pwa';
          return (
            <div key={rel.id} className="rounded-2xl bg-white dark:bg-[#261B18] border border-stone-200 dark:border-white/10 p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-sm font-bold text-[#2A1C19] dark:text-white">{rel.platformLabel}</div>
                  <div className="text-[11px] text-stone-500 dark:text-stone-300">
                    Downloads: {dlCount} · {rel.minOsRequirement}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => updateRelease(rel, { isPublished: !rel.isPublished })}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold cursor-pointer ${
                    rel.isPublished ? 'bg-emerald-500/20 text-emerald-700 dark:text-emerald-300' : 'bg-stone-200 dark:bg-stone-600/30 text-stone-600 dark:text-stone-300'
                  }`}
                >
                  {rel.isPublished ? 'Published' : 'Hidden'}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="text-[10px] text-stone-500 dark:text-stone-400 block">Version</label>
                  <input
                    type="text"
                    defaultValue={rel.version}
                    onBlur={(e) => updateRelease(rel, { version: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-[#2A1C19] dark:text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-stone-500 dark:text-stone-400 block">Build</label>
                  <input
                    type="text"
                    defaultValue={rel.buildNumber}
                    onBlur={(e) => updateRelease(rel, { buildNumber: e.target.value })}
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-[#2A1C19] dark:text-white"
                  />
                </div>
                <div>
                  <label className="text-[10px] text-stone-500 dark:text-stone-400 block">Channel</label>
                  <select
                    value={rel.channel}
                    onChange={(e) =>
                      updateRelease(rel, { channel: e.target.value as 'stable' | 'beta' })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-[#2A1C19] dark:text-white"
                  >
                    <option value="stable">Stable</option>
                    <option value="beta">Beta</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="text-[10px] text-stone-500 dark:text-stone-400 block">
                  {isStoreOnly ? 'Official Store / Invite URL' : 'Direct Binary URL (auto-populated on upload)'}
                </label>
                <input
                  type="text"
                  defaultValue={rel.storeUrl || rel.downloadUrl || ''}
                  onBlur={(e) =>
                    updateRelease(
                      rel,
                      isStoreOnly ? { storeUrl: e.target.value } : { downloadUrl: e.target.value }
                    )
                  }
                  placeholder={isStoreOnly ? 'https://apps.apple.com/... or https://play.google.com/...' : '/api/releases/download/...'}
                  className="w-full px-2.5 py-1.5 rounded-lg bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-[#2A1C19] dark:text-white"
                />
              </div>

              <textarea
                rows={2}
                defaultValue={rel.releaseNotes}
                onBlur={(e) => updateRelease(rel, { releaseNotes: e.target.value })}
                className="w-full px-2.5 py-1.5 rounded-lg bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-300 dark:border-white/15 text-stone-700 dark:text-stone-200"
              />

              {rel.sha256Checksum && (
                <div className="font-mono text-[10px] text-stone-600 dark:text-stone-300 break-all bg-[#FBF8F5] dark:bg-[#1A1210] border border-stone-200 dark:border-white/10 px-2.5 py-1.5 rounded-lg">
                  SHA-256: {rel.sha256Checksum}
                </div>
              )}

              {!isStoreOnly && (
                <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#B43E46] hover:bg-[#963138] text-white font-bold cursor-pointer">
                  {isUploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                  {isUploading ? 'Uploading & Computing SHA-256...' : 'Upload Release Package'}
                  <input
                    type="file"
                    accept=".apk,.exe,.msix,.dmg,.pkg,.appimage,.deb,.rpm,.zip"
                    className="hidden"
                    onChange={(e) => handleUploadPackage(rel, e)}
                  />
                </label>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
