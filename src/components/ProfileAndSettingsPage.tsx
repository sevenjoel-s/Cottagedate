import React, { useRef, useState } from 'react';
import {
  collection,
  deleteDoc,
  doc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from '../utils/localDataStore';
import {
  Check,
  CreditCard,
  ImagePlus,
  LifeBuoy,
  Send,
  Share2,
} from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import {
  PaymentRecord,
  PrivateAccount,
  PublicProfile,
  SubscriptionRecord,
  SupportTicket,
  UILanguage,
} from '../types';
import { formatMoney, toDateObj } from '../utils/adminDefaults';
import { UI_LANGUAGES } from '../utils/i18n';

interface ProfileAndSettingsPageProps {
  account: PrivateAccount;
  profile: PublicProfile | null;
  blockedUids: Set<string>;
  profilesById: Record<string, PublicProfile>;
  subscriptions: SubscriptionRecord[];
  payments: PaymentRecord[];
  supportTickets: SupportTicket[];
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
  subscriptions,
  payments,
  supportTickets,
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

  // Support ticket state
  const [ticketSubject, setTicketSubject] = useState('');
  const [ticketCategory, setTicketCategory] = useState<SupportTicket['category']>('billing');
  const [ticketMessage, setTicketMessage] = useState('');
  const [sendingTicket, setSendingTicket] = useState(false);
  const [ticketSaved, setTicketSaved] = useState(false);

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

  const handleSubmitTicket = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ticketSubject.trim() || !ticketMessage.trim()) return;
    setSendingTicket(true);
    setTicketSaved(false);
    try {
      const ref = doc(collection(db, 'supportTickets'));
      await setDoc(ref, {
        id: ref.id,
        uid: account.uid,
        userEmail: account.email,
        userName: profile?.displayName || account.email.split('@')[0],
        subject: ticketSubject.trim().slice(0, 140),
        category: ticketCategory,
        priority: ticketCategory === 'safety' ? 'high' : 'medium',
        status: 'open',
        message: ticketMessage.trim().slice(0, 2000),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setTicketSubject('');
      setTicketMessage('');
      setTicketSaved(true);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'supportTickets');
    } finally {
      setSendingTicket(false);
    }
  };

  const activeSubscription = subscriptions.find(
    (s) => s.status === 'active' || s.status === 'trialing'
  );

  return (
    <div className="max-w-4xl mx-auto px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#2A1C19]">Profile, Billing & Support</h1>
          <p className="text-sm text-stone-600">
            Account email ({account.email}) is kept private and never shown on discovery cards.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenInvite}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-[#2A1C19] hover:bg-stone-50 cursor-pointer"
          >
            <Share2 className="w-4 h-4" />
            Invite Friends
          </button>
          <button
            type="button"
            onClick={onOpenMembership}
            className="px-4 py-2 rounded-xl bg-[#B43E46] text-white text-xs font-semibold hover:bg-[#963138] cursor-pointer"
          >
            Tier: {account.membershipTier.toUpperCase()} ({account.paymentStatus})
          </button>
        </div>
      </div>

      {/* Active Subscription & Payment Receipts */}
      <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-base font-bold text-[#2A1C19] flex items-center gap-2">
            <CreditCard className="w-4 h-4 text-[#B43E46]" />
            Subscription & Payment Receipts
          </h2>
          <button
            type="button"
            onClick={onOpenMembership}
            className="text-xs font-semibold text-[#B43E46] hover:underline cursor-pointer"
          >
            Change / Upgrade Plan →
          </button>
        </div>

        {activeSubscription ? (
          <div className="p-4 rounded-xl bg-[#FBF8F5] border border-stone-200 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div>
              <div className="font-bold text-sm text-[#2A1C19]">
                {activeSubscription.planName} ({activeSubscription.status.toUpperCase()})
              </div>
              <div className="text-stone-600 tabular-nums">
                Locked Rate:{' '}
                <strong>
                  {formatMoney(activeSubscription.lockedPrice, activeSubscription.currency)}
                </strong>{' '}
                / {activeSubscription.billingCycle} · Protection:{' '}
                {activeSubscription.priceChangeConsentStatus}
              </div>
            </div>
            <div className="text-stone-600 tabular-nums">
              Period Ends:{' '}
              {toDateObj(activeSubscription.currentPeriodEnd)?.toLocaleDateString() || '—'}
            </div>
          </div>
        ) : (
          <p className="text-xs text-stone-500">
            You are currently on the Free Plan ($0/month). Upgrade anytime for unlimited chat & calls.
          </p>
        )}

        {payments.length > 0 && (
          <div className="space-y-2 pt-2">
            <div className="text-xs font-semibold text-stone-600">Recent Payment Receipts</div>
            <div className="divide-y divide-stone-100 border border-stone-200 rounded-xl">
              {payments.slice(0, 5).map((p) => (
                <div
                  key={p.id}
                  className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs tabular-nums"
                >
                  <div>
                    <span className="font-mono font-bold text-[#2A1C19]">{p.receiptNumber}</span> ·{' '}
                    {p.planName} ({p.gateway.toUpperCase()})
                  </div>
                  <div className="font-semibold">
                    {formatMoney(p.totalAmount, p.currency)} ·{' '}
                    <span className="uppercase text-[#B43E46]">{p.status}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Public Profile Form */}
      {profile && (
        <form
          onSubmit={handleSaveProfile}
          className="bg-white border border-stone-200 rounded-2xl p-6 space-y-5"
        >
          <div className="flex items-center gap-4">
            <img
              src={
                photoUrl ||
                '/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png'
              }
              alt={displayName}
              className="w-20 h-20 rounded-2xl object-cover border border-stone-200"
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
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-stone-300 text-xs font-semibold text-[#2A1C19] hover:bg-stone-50 cursor-pointer"
              >
                <ImagePlus className="w-4 h-4" />
                Change Profile Photo
              </button>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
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
              <label className="block text-xs font-semibold text-stone-700 mb-1">Display Name</label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Age</label>
              <input
                type="number"
                min={18}
                max={120}
                value={age}
                onChange={(e) => setAge(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">City</label>
              <input
                type="text"
                value={city}
                onChange={(e) => setCity(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Country</label>
              <input
                type="text"
                value={country}
                onChange={(e) => setCountry(e.target.value)}
                required
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Languages Spoken</label>
              <input
                type="text"
                value={languages}
                onChange={(e) => setLanguages(e.target.value)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">App Interface Language</label>
              <select
                value={uiLang}
                onChange={(e) => onChangeUiLang(e.target.value as UILanguage)}
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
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
            <label className="block text-xs font-semibold text-stone-700 mb-1">Interests</label>
            <input
              type="text"
              value={interests}
              onChange={(e) => setInterests(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-stone-700 mb-1">Bio</label>
            <textarea
              rows={3}
              value={bio}
              onChange={(e) => setBio(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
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
              className="px-6 py-2.5 rounded-xl bg-[#B43E46] text-white text-sm font-semibold hover:bg-[#963138] cursor-pointer"
            >
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      )}

      {/* Support Ticket Center */}
      <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-4">
        <h2 className="text-base font-bold text-[#2A1C19] flex items-center gap-2">
          <LifeBuoy className="w-4 h-4 text-[#B43E46]" />
          Customer Support & Billing Help
        </h2>
        <form onSubmit={handleSubmitTicket} className="space-y-3">
          <div className="grid sm:grid-cols-3 gap-3">
            <input
              type="text"
              required
              maxLength={140}
              value={ticketSubject}
              onChange={(e) => setTicketSubject(e.target.value)}
              placeholder="Subject (e.g., Billing receipt question)"
              className="sm:col-span-2 px-3 py-2 rounded-xl border border-stone-300 text-sm"
            />
            <select
              value={ticketCategory}
              onChange={(e) => setTicketCategory(e.target.value as SupportTicket['category'])}
              className="px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
            >
              <option value="billing">Billing & Refunds</option>
              <option value="account">Account Access</option>
              <option value="safety">Safety & Abuse</option>
              <option value="technical">Technical Issue</option>
              <option value="other">Other</option>
            </select>
          </div>
          <textarea
            rows={2}
            required
            maxLength={2000}
            value={ticketMessage}
            onChange={(e) => setTicketMessage(e.target.value)}
            placeholder="Describe how Support Admin can assist you..."
            className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
          />
          <div className="flex items-center justify-between">
            {ticketSaved ? (
              <span className="text-xs font-semibold text-emerald-700">
                Support ticket submitted! Our Support team will reply shortly.
              </span>
            ) : (
              <span />
            )}
            <button
              type="submit"
              disabled={sendingTicket}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#B43E46] text-white text-xs font-semibold hover:bg-[#963138] cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" />
              {sendingTicket ? 'Submitting...' : 'Submit Ticket'}
            </button>
          </div>
        </form>

        {supportTickets.length > 0 && (
          <div className="space-y-2 pt-2 border-t border-stone-100">
            {supportTickets.map((t) => (
              <div key={t.id} className="p-3 rounded-xl border border-stone-200 text-xs space-y-1">
                <div className="flex justify-between font-bold text-[#2A1C19]">
                  <span>{t.subject}</span>
                  <span className="uppercase text-[#B43E46]">{t.status}</span>
                </div>
                <p className="text-stone-600">{t.message}</p>
                {t.adminReply && (
                  <div className="p-2 rounded-lg bg-[#FBF8F5] text-[#2A1C19]">
                    <strong>Support Reply:</strong> {t.adminReply}
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Blocked Users */}
      <div className="bg-white border border-stone-200 rounded-2xl p-6 space-y-3">
        <h2 className="text-base font-bold text-[#2A1C19]">Blocked Members ({blockedUids.size})</h2>
        {blockedUids.size === 0 ? (
          <p className="text-xs text-stone-500">You have not blocked any members.</p>
        ) : (
          <div className="space-y-2">
            {Array.from(blockedUids).map((bUid) => (
              <div key={bUid} className="flex items-center justify-between py-2 border-b border-stone-100 text-sm">
                <span>{profilesById[bUid]?.displayName || bUid}</span>
                <button
                  type="button"
                  onClick={() => handleUnblock(bUid)}
                  className="text-xs font-semibold text-[#B43E46] hover:underline cursor-pointer"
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
