import React, { useMemo, useState } from 'react';
import { doc, getDoc, serverTimestamp, setDoc, updateDoc } from 'firebase/firestore';
import {
  Bookmark,
  CheckCircle2,
  Flag,
  Heart,
  LayoutGrid,
  Layers,
  MapPin,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { db, handleFirestoreError, isAuthorizedAdminEmail, OperationType } from '../firebase';
import { PublicProfile } from '../types';
import { computeCompatibility } from '../utils/matching';
import { OnlineBadge } from './OnlineBadge';

interface DiscoverPageProps {
  currentUserUid: string;
  myProfile: PublicProfile | null;
  profiles: PublicProfile[];
  swipedUids: Set<string>;
  favoriteUids: Set<string>;
  blockedUids: Set<string>;
  onOpenChatWith: (otherProfile: PublicProfile) => void;
}

export const DiscoverPage: React.FC<DiscoverPageProps> = ({
  currentUserUid,
  myProfile,
  profiles,
  swipedUids,
  favoriteUids,
  blockedUids,
  onOpenChatWith,
}) => {
  const [viewMode, setViewMode] = useState<'swipe' | 'grid'>('swipe');
  const [countryFilter, setCountryFilter] = useState('');
  const [languageFilter, setLanguageFilter] = useState('');
  const [onlineOnly, setOnlineOnly] = useState(false);
  const [verifiedOnly, setVerifiedOnly] = useState(false);
  const [maxAge, setMaxAge] = useState(65);
  const [matchedBanner, setMatchedBanner] = useState<PublicProfile | null>(null);
  const [reportTarget, setReportTarget] = useState<PublicProfile | null>(null);
  const [reportReason, setReportReason] = useState('Suspicious or fake profile');
  const [reportDetails, setReportDetails] = useState('');
  const [actionBusy, setActionBusy] = useState(false);

  const visibleProfiles = useMemo(() => {
    return profiles
      .filter((p) => {
        // Strictly hide self, hidden profiles, blocked profiles, and any admin
        if (p.uid === currentUserUid) return false;
        if (p.isHidden) return false;
        if (blockedUids.has(p.uid)) return false;
        if (isAuthorizedAdminEmail(p.displayName)) return false;

        if (onlineOnly && !p.isOnline) return false;
        if (verifiedOnly && !p.verified) return false;
        if (p.age > maxAge) return false;

        if (countryFilter.trim()) {
          const q = countryFilter.trim().toLowerCase();
          const matchLoc =
            p.country.toLowerCase().includes(q) ||
            (p.city || '').toLowerCase().includes(q) ||
            p.displayName.toLowerCase().includes(q);
          if (!matchLoc) return false;
        }
        if (languageFilter.trim()) {
          const lq = languageFilter.trim().toLowerCase();
          const hasLang = (p.languages || []).some((l) => l.toLowerCase().includes(lq));
          if (!hasLang) return false;
        }
        return true;
      })
      .sort((a, b) => computeCompatibility(myProfile, b) - computeCompatibility(myProfile, a));
  }, [profiles, currentUserUid, blockedUids, onlineOnly, verifiedOnly, maxAge, countryFilter, languageFilter, myProfile]);

  const unswipedProfiles = useMemo(
    () => visibleProfiles.filter((p) => !swipedUids.has(p.uid)),
    [visibleProfiles, swipedUids]
  );

  const activeSwipeCard = unswipedProfiles[0] || null;

  const handleSwipe = async (target: PublicProfile, action: 'like' | 'pass' | 'superlike') => {
    if (actionBusy) return;
    setActionBusy(true);
    try {
      const swipeId = `${currentUserUid}_${target.uid}`;
      await setDoc(doc(db, 'swipes', swipeId), {
        fromUid: currentUserUid,
        toUid: target.uid,
        action,
        createdAt: serverTimestamp(),
      });

      // Create/ensure match record when liked or superliked
      if (action === 'like' || action === 'superlike') {
        const sorted = [currentUserUid, target.uid].sort();
        const matchId = `${sorted[0]}_${sorted[1]}`;
        const matchRef = doc(db, 'matches', matchId);
        const existingMatch = await getDoc(matchRef);
        const lastMsg = action === 'superlike' ? 'Sent a Super-Like!' : 'Matched on COTTAGE';
        if (!existingMatch.exists()) {
          await setDoc(matchRef, {
            userA: sorted[0],
            userB: sorted[1],
            participants: sorted,
            lastMessage: lastMsg,
            lastMessageAt: serverTimestamp(),
            createdAt: serverTimestamp(),
          });
        } else {
          await updateDoc(matchRef, {
            lastMessage: lastMsg,
            lastMessageAt: serverTimestamp(),
          });
        }
        setMatchedBanner(target);
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'swipes');
    } finally {
      setActionBusy(false);
    }
  };

  const handleToggleFavorite = async (target: PublicProfile) => {
    const favId = `${currentUserUid}_${target.uid}`;
    try {
      if (favoriteUids.has(target.uid)) {
        const { deleteDoc } = await import('firebase/firestore');
        await deleteDoc(doc(db, 'favorites', favId));
      } else {
        await setDoc(doc(db, 'favorites', favId), {
          ownerId: currentUserUid,
          targetUid: target.uid,
          createdAt: serverTimestamp(),
        });
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `favorites/${favId}`);
    }
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    try {
      const reportId = `${currentUserUid}_${reportTarget.uid}_${Date.now()}`;
      await setDoc(doc(db, 'reports', reportId), {
        id: reportId,
        reporterId: currentUserUid,
        reportedUid: reportTarget.uid,
        reason: reportReason,
        details: reportDetails.trim().slice(0, 1000),
        status: 'open',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
      setReportTarget(null);
      setReportDetails('');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'reports');
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header & View Toggle */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#2A1C19]">Discover Global Members</h1>
          <p className="text-sm text-stone-600">
            Ranked by shared interests, languages, and relationship intent.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-stone-200/70 rounded-xl self-start">
          <button
            type="button"
            onClick={() => setViewMode('swipe')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              viewMode === 'swipe' ? 'bg-white text-[#2A1C19] shadow-sm' : 'text-stone-600 hover:text-[#2A1C19]'
            }`}
          >
            <Layers className="w-4 h-4" />
            Card Stack
          </button>
          <button
            type="button"
            onClick={() => setViewMode('grid')}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
              viewMode === 'grid' ? 'bg-white text-[#2A1C19] shadow-sm' : 'text-stone-600 hover:text-[#2A1C19]'
            }`}
          >
            <LayoutGrid className="w-4 h-4" />
            Grid ({visibleProfiles.length})
          </button>
        </div>
      </div>

      {/* Filters Bar */}
      <div className="bg-white border border-stone-200 rounded-2xl p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-center">
        <div className="relative">
          <Search className="w-4 h-4 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={countryFilter}
            onChange={(e) => setCountryFilter(e.target.value)}
            placeholder="Country, city, or name..."
            className="w-full pl-9 pr-3 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#B43E46]"
          />
        </div>
        <input
          type="text"
          value={languageFilter}
          onChange={(e) => setLanguageFilter(e.target.value)}
          placeholder="Language (e.g. Amharic)"
          className="w-full px-3 py-2 rounded-xl border border-stone-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#B43E46]"
        />
        <div className="flex items-center gap-2 text-xs text-stone-700">
          <span className="whitespace-nowrap">Max Age: <strong className="tabular-nums">{maxAge}</strong></span>
          <input
            type="range"
            min={18}
            max={80}
            value={maxAge}
            onChange={(e) => setMaxAge(Number(e.target.value))}
            className="w-full accent-[#B43E46]"
          />
        </div>
        <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
          <input
            type="checkbox"
            checked={onlineOnly}
            onChange={(e) => setOnlineOnly(e.target.checked)}
            className="rounded border-stone-300 accent-emerald-600"
          />
          Online Now Only
        </label>
        <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 cursor-pointer">
          <input
            type="checkbox"
            checked={verifiedOnly}
            onChange={(e) => setVerifiedOnly(e.target.checked)}
            className="rounded border-stone-300 accent-[#B43E46]"
          />
          Verified Profiles Only
        </label>
      </div>

      {/* Match Banner */}
      {matchedBanner && (
        <div className="rounded-2xl bg-gradient-to-r from-[#2E1918] via-[#B43E46] to-[#E86F52] text-white p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img
              src={matchedBanner.photoUrl || '/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png'}
              alt={matchedBanner.displayName}
              className="w-12 h-12 rounded-xl object-cover border border-white/25"
            />
            <div>
              <div className="text-xs font-semibold text-[#F4A259]">Connection Created</div>
              <div className="text-base font-bold">
                You connected with {matchedBanner.displayName}! Start a translated conversation now.
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const target = matchedBanner;
                setMatchedBanner(null);
                onOpenChatWith(target);
              }}
              className="px-4 py-2 rounded-xl bg-white text-[#2A1C19] text-xs font-bold hover:bg-stone-100 cursor-pointer"
            >
              Message {matchedBanner.displayName}
            </button>
            <button
              type="button"
              onClick={() => setMatchedBanner(null)}
              className="p-2 rounded-lg hover:bg-white/15 cursor-pointer"
              aria-label="Dismiss match notice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      {viewMode === 'swipe' ? (
        <div className="max-w-md mx-auto">
          {activeSwipeCard ? (
            <div className="bg-white rounded-3xl border border-stone-200 overflow-hidden shadow-sm">
              <div className="aspect-[4/5] relative bg-stone-200">
                <img
                  src={
                    activeSwipeCard.photoUrl ||
                    '/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png'
                  }
                  alt={activeSwipeCard.displayName}
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#1A1210]/90 via-[#2A1C19]/50 to-transparent p-5 text-white space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="text-2xl font-bold flex items-center gap-1.5">
                      <span>{activeSwipeCard.displayName}, {activeSwipeCard.age}</span>
                      {activeSwipeCard.verified && <CheckCircle2 className="w-5 h-5 text-sky-400" />}
                    </h2>
                    <span className="text-xs font-semibold text-[#F4A259] tabular-nums">
                      {computeCompatibility(myProfile, activeSwipeCard)}% Match
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-stone-200">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5" />
                      {activeSwipeCard.city ? `${activeSwipeCard.city}, ` : ''}
                      {activeSwipeCard.country}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className={activeSwipeCard.isOnline ? 'text-emerald-300 font-semibold' : 'text-stone-300'}>
                      {activeSwipeCard.isOnline ? 'Online' : 'Offline'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-5 space-y-4">
                <p className="text-sm text-stone-700 leading-relaxed">
                  {activeSwipeCard.bio || 'Exploring international friendships and meaningful connections on COTTAGE.'}
                </p>
                <div className="text-xs text-stone-500">
                  Speaks: <span className="text-[#2A1C19] font-medium">{(activeSwipeCard.languages || ['English']).join(', ')}</span>
                  <span className="mx-1.5" aria-hidden="true">·</span>
                  Interests: <span className="text-[#2A1C19] font-medium">{(activeSwipeCard.interests || []).slice(0, 4).join(', ')}</span>
                </div>

                <div className="flex items-center justify-between gap-3 pt-2">
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleSwipe(activeSwipeCard, 'pass')}
                    aria-label="Pass"
                    className="flex-1 py-3 rounded-xl border border-stone-200 text-stone-700 hover:bg-stone-50 font-semibold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <X className="w-5 h-5 text-stone-500" />
                    Pass
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleSwipe(activeSwipeCard, 'superlike')}
                    aria-label="Super Like"
                    className="py-3 px-4 rounded-xl border border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 font-semibold text-sm inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Sparkles className="w-4 h-4 text-amber-600" />
                    Super
                  </button>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() => handleSwipe(activeSwipeCard, 'like')}
                    aria-label="Like"
                    className="flex-1 py-3 rounded-xl bg-[#B43E46] text-white hover:bg-[#963138] font-semibold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Heart className="w-5 h-5" />
                    Connect
                  </button>
                </div>

                <div className="flex items-center justify-between pt-2 border-t border-stone-100 text-xs text-stone-500">
                  <button
                    type="button"
                    onClick={() => handleToggleFavorite(activeSwipeCard)}
                    className="inline-flex items-center gap-1 hover:text-[#B43E46] cursor-pointer"
                  >
                    <Bookmark className="w-3.5 h-3.5" />
                    {favoriteUids.has(activeSwipeCard.uid) ? 'Saved in Favorites' : 'Save Favorite'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReportTarget(activeSwipeCard)}
                    className="inline-flex items-center gap-1 hover:text-[#B43E46] cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5" />
                    Report
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-white border border-stone-200 rounded-2xl p-8 text-center space-y-3">
              <h3 className="text-lg font-bold text-[#2A1C19]">You have reviewed all filtered cards</h3>
              <p className="text-sm text-stone-600">
                Switch to Grid view to revisit members or adjust your filters above.
              </p>
              <button
                type="button"
                onClick={() => setViewMode('grid')}
                className="px-5 py-2.5 rounded-xl bg-[#B43E46] text-white text-sm font-semibold hover:bg-[#963138] cursor-pointer"
              >
                Open Grid View
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
          {visibleProfiles.length === 0 ? (
            <div className="col-span-full bg-white border border-stone-200 rounded-2xl p-10 text-center text-sm text-stone-600">
              No members match your current filters. Try clearing your location or online filter.
            </div>
          ) : (
            visibleProfiles.map((member) => (
              <div
                key={member.uid}
                className="bg-white rounded-2xl border border-stone-200 overflow-hidden flex flex-col"
              >
                <div className="aspect-square bg-stone-100 relative overflow-hidden">
                  <img
                    src={
                      member.photoUrl ||
                      '/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png'
                    }
                    alt={member.displayName}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-bold text-[#2A1C19] truncate">
                        {member.displayName}, {member.age}
                      </h3>
                      <OnlineBadge isOnline={member.isOnline} />
                    </div>
                    <div className="text-xs text-stone-500 mt-0.5 truncate">
                      {member.city ? `${member.city}, ` : ''}{member.country} ·{' '}
                      <span className="tabular-nums font-medium text-[#B43E46]">
                        {computeCompatibility(myProfile, member)}% match
                      </span>
                    </div>
                    <p className="text-xs text-stone-600 mt-2 line-clamp-2">{member.bio}</p>
                  </div>

                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => handleSwipe(member, 'like')}
                      className="flex-1 py-2 rounded-xl bg-[#B43E46] text-white text-xs font-semibold hover:bg-[#963138] cursor-pointer"
                    >
                      Connect & Chat
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleFavorite(member)}
                      aria-label="Favorite"
                      className={`p-2 rounded-xl border cursor-pointer ${
                        favoriteUids.has(member.uid)
                          ? 'border-amber-300 bg-amber-50 text-amber-700'
                          : 'border-stone-200 text-stone-600 hover:bg-stone-50'
                      }`}
                    >
                      <Bookmark className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Safety Report Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 bg-[#1A1210]/65 flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitReport}
            className="bg-white rounded-2xl border border-stone-200 max-w-md w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold text-[#2A1C19]">Report {reportTarget.displayName}</h3>
              <button type="button" onClick={() => setReportTarget(null)} className="p-1 text-stone-400 hover:text-stone-700 cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
            >
              <option value="Suspicious or fake profile">Suspicious or fake profile</option>
              <option value="Harassment or abusive behavior">Harassment or abusive behavior</option>
              <option value="Financial solicitation / scam">Financial solicitation / scam</option>
              <option value="Inappropriate content">Inappropriate content</option>
            </select>
            <textarea
              rows={3}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="Provide details for our safety team..."
              className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="px-4 py-2 rounded-xl border border-stone-200 text-sm font-semibold text-stone-700 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[#B43E46] text-white text-sm font-semibold hover:bg-[#963138] cursor-pointer"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
