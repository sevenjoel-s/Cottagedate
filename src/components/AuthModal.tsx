import React, { useState } from 'react';
import { signInWithPopup, User } from 'firebase/auth';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { Loader2, ShieldCheck, X } from 'lucide-react';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isAuthorizedAdminEmail,
  OperationType,
} from '../firebase';
import { AppSettings } from '../types';

interface AuthModalProps {
  isOpen: boolean;
  pendingUser: User | null;
  needsOnboarding: boolean;
  settings: AppSettings;
  onClose: () => void;
  onCompleted: () => void;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  pendingUser,
  needsOnboarding,
  settings,
  onClose,
  onCompleted,
}) => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Onboarding fields
  const [displayName, setDisplayName] = useState(pendingUser?.displayName || '');
  const [age, setAge] = useState('25');
  const [gender, setGender] = useState('Woman');
  const [lookingFor, setLookingFor] = useState('Everyone');
  const [city, setCity] = useState('');
  const [country, setCountry] = useState('');
  const [languages, setLanguages] = useState('English');
  const [interests, setInterests] = useState('Travel, Coffee, Culture');
  const [intent, setIntent] = useState('Serious Relationship');
  const [bio, setBio] = useState('');

  if (!isOpen) return null;

  const handleGoogleLogin = async () => {
    setError('');
    setLoading(true);
    try {
      await signInWithPopup(auth, googleProvider);
      // App.tsx auth listener handles loading account/profile and onboarding state
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleCompleteOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingUser) return;

    const minAge = Math.max(18, Number(settings.minimumAge || 18));
    const numericAge = parseInt(age, 10);
    if (isNaN(numericAge) || numericAge < minAge || numericAge > 120) {
      setError(`You must be ${minAge} or older to join ${settings.siteName || 'COTTAGE'}.`);
      return;
    }
    if (!displayName.trim() || !country.trim()) {
      setError('Display name and country are required.');
      return;
    }

    setLoading(true);
    setError('');

    try {
      const refCode = new URLSearchParams(window.location.search).get('ref') || '';
      const isAdminEmail = isAuthorizedAdminEmail(pendingUser.email);

      await setDoc(doc(db, 'accounts', pendingUser.uid), {
        uid: pendingUser.uid,
        email: pendingUser.email || '',
        role: isAdminEmail ? 'admin' : 'user',
        paymentStatus: isAdminEmail ? 'paid' : 'unpaid',
        membershipTier: isAdminEmail ? 'vip' : 'free',
        freeMessagesUsed: 0,
        coins: 20,
        referredBy: refCode.slice(0, 128),
        profileCompleted: true,
        emailVerified: pendingUser.emailVerified,
        suspended: false,
        preferredLanguage: settings.defaultLanguage || 'en',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });

      // Only non-admin members appear in public discovery profiles!
      if (!isAdminEmail) {
        const langList = languages
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 8);
        const interestList = interests
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean)
          .slice(0, 10);

        await setDoc(doc(db, 'profiles', pendingUser.uid), {
          uid: pendingUser.uid,
          displayName: displayName.trim().slice(0, 80),
          age: numericAge,
          gender,
          lookingFor,
          city: city.trim().slice(0, 80),
          country: country.trim().slice(0, 80),
          bio: bio.trim().slice(0, 800),
          interests: interestList.length > 0 ? interestList : ['Culture'],
          languages: langList.length > 0 ? langList : ['English'],
          intent,
          photoUrl:
            pendingUser.photoURL ||
            '/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png',
          photos: pendingUser.photoURL ? [pendingUser.photoURL] : [],
          verified: false,
          membershipTier: 'free',
          isOnline: true,
          lastSeen: serverTimestamp(),
          referralCode: pendingUser.uid.slice(0, 10),
          isHidden: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      // Dispatch confirmation email when newly registered email is unverified
      if (!pendingUser.emailVerified) {
        try {
          const idToken = await pendingUser.getIdToken();
          void fetch('/api/email/verification/send', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${idToken}`,
            },
            body: JSON.stringify({ displayName: displayName.trim() }),
          }).catch(() => {});
        } catch {
          // Non-blocking
        }
      }

      onCompleted();
    } catch (err) {
      setError('Could not complete registration. Please check your details.');
      handleFirestoreError(err, OperationType.CREATE, `accounts/${pendingUser.uid}`);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#1A1210]/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
      <div className="bg-white rounded-2xl border border-stone-200 max-w-lg w-full p-6 shadow-2xl relative my-8">
        {!needsOnboarding && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in"
            className="absolute top-4 right-4 p-2 rounded-lg text-stone-400 hover:text-stone-700 hover:bg-stone-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        )}

        {!needsOnboarding ? (
          <div className="text-center space-y-5 py-3">
            <img
              src={
                settings.logoUrl ||
                '/assets/aistudio/Cottage_Dating_logo-removebg-preview_d931e52e.png'
              }
              alt={settings.siteName || 'COTTAGE'}
              className="h-16 mx-auto object-contain"
            />
            <div className="space-y-1.5">
              <h2 className="text-2xl font-bold text-[#2A1C19]">
                Welcome to {settings.siteName || 'COTTAGE'}
              </h2>
              <p className="text-sm text-stone-600">
                Sign in with your verified Google account to start on our Free Plan, discover global matches, translate chats live, and join voice & video calls.
              </p>
            </div>

            {!settings.registrationOpen && (
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3 text-xs text-amber-900">
                New registrations are currently paused by the administrator. Existing members and admin can still sign in.
              </div>
            )}

            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading}
              className="w-full py-3 px-5 rounded-xl bg-[#B43E46] text-white font-semibold text-sm hover:bg-[#963138] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2.5 cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <ShieldCheck className="w-4 h-4" />
              )}
              Continue with Google
            </button>
            <p className="text-xs text-stone-500">
              {Math.max(18, Number(settings.minimumAge || 18))}+ international community · Verified identity & privacy protection
            </p>
          </div>
        ) : (
          <form onSubmit={handleCompleteOnboarding} className="space-y-4">
            <div className="space-y-1">
              <h2 className="text-xl font-bold text-[#2A1C19]">
                Complete Your {settings.siteName || 'COTTAGE'} Profile
              </h2>
              <p className="text-xs text-stone-600">
                Your Google account ({pendingUser?.email}) is verified. Tell the community about yourself.
              </p>
            </div>

            {error && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700">
                {error}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Display Name</label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Age ({Math.max(18, Number(settings.minimumAge || 18))}+)
                </label>
                <input
                  type="number"
                  min={Math.max(18, Number(settings.minimumAge || 18))}
                  max={120}
                  required
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Gender</label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
                >
                  <option value="Woman">Woman</option>
                  <option value="Man">Man</option>
                  <option value="Non-binary">Non-binary</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Looking For</label>
                <select
                  value={lookingFor}
                  onChange={(e) => setLookingFor(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
                >
                  <option value="Everyone">Everyone</option>
                  <option value="Women">Women</option>
                  <option value="Men">Men</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">City</label>
                <input
                  type="text"
                  maxLength={80}
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="e.g. Addis Ababa"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Country</label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={country}
                  onChange={(e) => setCountry(e.target.value)}
                  placeholder="e.g. Ethiopia"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Languages</label>
                <input
                  type="text"
                  value={languages}
                  onChange={(e) => setLanguages(e.target.value)}
                  placeholder="English, Amharic"
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Intent</label>
                <select
                  value={intent}
                  onChange={(e) => setIntent(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
                >
                  <option value="Serious Relationship">Serious Relationship</option>
                  <option value="Long-Term & Travel Partner">Long-Term & Travel Partner</option>
                  <option value="Friendship & Dating">Friendship & Dating</option>
                  <option value="Cultural Exchange">Cultural Exchange</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold text-stone-700 mb-1">Interests (comma separated)</label>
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
                rows={2}
                maxLength={800}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="Share what brings you to COTTAGE..."
                className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-[#B43E46] text-white font-semibold text-sm hover:bg-[#963138] disabled:opacity-50 transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading && <Loader2 className="w-4 h-4 animate-spin" />}
              Verify & Enter COTTAGE
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
