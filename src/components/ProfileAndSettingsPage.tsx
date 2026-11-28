import React, { useRef, useState } from 'react';
import { deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { Check, ImagePlus, Share2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { PrivateAccount, PublicProfile, UILanguage } from '../types';
import { UI_LANGUAGES } from '../utils/i18n';

interface ProfileAndSettingsPageProps {
  account: PrivateAccount;
  profile: PublicProfile | null;
  blockedUids: Set<string>;
  profilesById: Record<string, PublicProfile>;
  uiLang: UILanguage;
  onChangeUiLang: (lang: UILanguage) => void;
  onOpenInvite: () => void;
  onOpenMembership: () => void;
}

export const ProfileAndSettingsPage: React.FC<ProfileAndSettingsPageProps> = ({
  account,
  profile,
  blockedUids,
  profilesById,
  uiLang,
  onChangeUiLang,
  onOpenInvite,
  onOpenMembership,
}) => {
  const [displayName, setDisplayName] = useState(profile?.displayName || '');
  const [age, setAge] = useState(String(profile?.age || 25));
  const [city, setCity] = useState(profile?.city || '');
  const [country, setCountry] = useState(profile?.country || '');
  const [bio, setBio] = useState(profile?.bio || '');
  const [languages, setLanguages] = useState((profile?.languages || ['English']).join(', '));
  const [interests, setInterests] = useState((profile?.interests || []).join(', '));
  const [photoUrl, setPhotoUrl] = useState(profile?.photoUrl || '');
  const [isOnline, setIsOnline] = useState(profile?.isOnline ?? true);
  const [saving, setSaving] = useState(false);
  const [savedOk, setSavedOk] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append('file', file);
    const res = await fetch('/api/upload', { method: 'POST', body: form });
    const data = (await res.json()) as { url?: string };
    if (res.ok && data.url) {
      setPhotoUrl(data.url);
    }
  };

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setSavedOk(false);
    try {
      await updateDoc(doc(db, 'profiles', account.uid), {
        displayName: displayName.trim().slice(0, 80),
        age: Math.min(120, Math.max(18, parseInt(age, 10) || 25)),
        city: city.trim().slice(0, 80),
        country: country.trim().slice(0, 80),
        bio: bio.trim().slice(0, 800),
        languages: languages
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 8),
        interests: interests
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 10),
        photoUrl: photoUrl || profile.photoUrl || '',
        isOnline,
        lastSeen: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      await updateDoc(doc(db, 'accounts', account.uid), {
        preferredLanguage: uiLang,
        updatedAt: serverTimestamp(),
      });
      setSavedOk(true);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `profiles/${account.uid}`);
    } finally {
      setSaving(false);
    }
  };

  const handleUnblock = async (blockedUid: string) => {
    try {
      await deleteDoc(doc(db, 'blocks', `${account.uid}_${blockedUid}`));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `blocks/${account.uid}_${blockedUid}`);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-950">Profile & Account Settings</h1>
          <p className="text-sm text-slate-600">
            Account email ({account.email}) is kept private and never shown on discovery cards.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenInvite}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            Invite Friends
          </button>
          <button
            type="button"
            onClick={onOpenMembership}
            className="px-4 py-2 rounded-xl bg-indigo-900 text-white text-xs font-semibold hover:bg-indigo-800 cursor-pointer"
          >
            Tier: {account.membershipTier.toUpperCase()} ({account.paymentStatus})
          </button>
        </div>
      </div>

      {profile && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white border border-slate-200 rounded-2xl p-6 space-y-5"
        >
          <div className="flex items-center gap-4">
            <img
              src={
                photoUrl ||
                '/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png'
              }
              alt={displayName}
              className="w-20 h-20 rounded-2xl object-cover border border-slate-200"
            />
            <div className="space-y-2">
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-800 hover:bg-slate-50 cursor-pointer"
              >
                <ImagePlus className="w-4 h-4" />
                Change Profile Photo
              </button>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isOnline}
                    onChange={(e) => setIsOnline(e.target.checked)}
                    className="accent-emerald-600"
                  />
                  Show Online status to members
                </label>
              </div>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Display Name</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Age</label>
              <input
                type="number"
                min={18}
                max={120}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Country</label>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Languages Spoken</label>
              <input
                type="text"
                value={languages}
                onChange={(e) => setLanguages(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">App Interface Language</label>
              <select
                value={uiLang}
                onChange={(e) => onChangeUiLang(e.target.value as UILanguage)}
                className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm bg-white"
              >
                {UI_LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Interests</label>
            <input
              type="text"
              value={interests}
              onChange={(e) => setInterests(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1">Bio</label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-sm"
            />
          </div>

          <div className="flex items-center justify-between">
            {savedOk ? (
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
                <Check className="w-4 h-4" />
                Profile & preferences saved
              </span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-2.5 rounded-xl bg-indigo-900 text-white text-sm font-semibold hover:bg-indigo-800 cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      )}

      {/* Blocked Users */}
      <div className="bg-white border border-slate-200 rounded-2xl p-6 space-y-3">
        <h2 className="text-base font-bold text-slate-900">Blocked Members ({blockedUids.size})</h2>
        {blockedUids.size === 0 ? (
          <p className="text-xs text-slate-500">You have not blocked any members.</p>
        ) : (
          <div className="space-y-2">
            {Array.from(blockedUids).map((bUid) => (
              <div key={bUid} className="flex items-center justify-between py-2 border-b border-slate-100 text-sm">
                <span>{profilesById[bUid]?.displayName || bUid}</span>
                <button
                  type="button"
                  onClick={() => handleUnblock(bUid)}
                  className="text-xs font-semibold text-indigo-700 hover:underline cursor-pointer"
                >
                  Unblock
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
