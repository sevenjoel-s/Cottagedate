import React, { useState } from 'react';
import { MessageSquare, Phone, Video } from 'lucide-react';
import { MatchRecord, PublicProfile } from '../types';
import { OnlineBadge } from './OnlineBadge';

interface MatchesAndNetworkPageProps {
  currentUserUid: string;
  matches: MatchRecord[];
  profilesById: Record<string, PublicProfile>;
  likedByUids: Set<string>;
  sentLikeUids: Set<string>;
  favoriteUids: Set<string>;
  onOpenChat: (match: MatchRecord, other: PublicProfile) => void;
  onStartCall: (other: PublicProfile, callType: 'audio' | 'video') => void;
  onConnectProfile: (other: PublicProfile) => void;
}

export const MatchesAndNetworkPage: React.FC<MatchesAndNetworkPageProps> = ({
  currentUserUid,
  matches,
  profilesById,
  likedByUids,
  sentLikeUids,
  favoriteUids,
  onOpenChat,
  onStartCall,
  onConnectProfile,
}) => {
  const [tab, setTab] = useState<'matches' | 'received' | 'sent' | 'favorites'>('matches');

  const renderProfileCard = (other: PublicProfile, match?: MatchRecord) => {
    if (other.isHidden) return null;
    return (
      <div
        key={other.uid}
        className="bg-white rounded-2xl border border-stone-200 overflow-hidden flex flex-col"
      >
        <div className="aspect-[4/3] bg-stone-100 overflow-hidden">
          <img
            src={other.photoUrl || '/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png'}
            alt={other.displayName}
            className="w-full h-full object-cover"
          />
        </div>
        <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-bold text-[#2A1C19] truncate">
                {other.displayName}, {other.age}
              </h3>
              <OnlineBadge isOnline={other.isOnline} />
            </div>
            <div className="text-xs text-stone-500 mt-0.5 truncate">
              {other.city ? `${other.city}, ` : ''}{other.country}
            </div>
            {match?.lastMessage && (
              <p className="text-xs text-stone-600 mt-2 truncate">{match.lastMessage}</p>
            )}
          </div>

          <div className="flex items-center gap-2 pt-1">
            {match ? (
              <>
                <button
                  type="button"
                  onClick={() => onOpenChat(match, other)}
                  className="flex-1 py-2 px-3 rounded-xl bg-[#B43E46] text-white text-xs font-semibold hover:bg-[#963138] inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  Chat
                </button>
                <button
                  type="button"
                  onClick={() => onStartCall(other, 'audio')}
                  aria-label="Voice Call"
                  className="p-2 rounded-xl border border-stone-200 text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  <Phone className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onStartCall(other, 'video')}
                  aria-label="Video Call"
                  className="p-2 rounded-xl border border-stone-200 text-stone-700 hover:bg-stone-50 cursor-pointer"
                >
                  <Video className="w-4 h-4" />
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={() => onConnectProfile(other)}
                className="w-full py-2 rounded-xl bg-[#B43E46] text-white text-xs font-semibold hover:bg-[#963138] cursor-pointer"
              >
                Message / Connect
              </button>
            )}
          </div>
        </div>
      </div>
    );
  };

  const matchCards = matches
    .map((m) => {
      const otherUid = m.userA === currentUserUid ? m.userB : m.userA;
      const other = profilesById[otherUid];
      return other && !other.isHidden ? { match: m, other } : null;
    })
    .filter((item): item is { match: MatchRecord; other: PublicProfile } => Boolean(item));

  const receivedList = Array.from(likedByUids)
    .map((uid) => profilesById[uid])
    .filter((p): p is PublicProfile => Boolean(p && !p.isHidden));

  const sentList = Array.from(sentLikeUids)
    .map((uid) => profilesById[uid])
    .filter((p): p is PublicProfile => Boolean(p && !p.isHidden));

  const favoriteList = Array.from(favoriteUids)
    .map((uid) => profilesById[uid])
    .filter((p): p is PublicProfile => Boolean(p && !p.isHidden));

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#2A1C19]">Matches & Network</h1>
          <p className="text-sm text-stone-600">
            View mutual connections, people who liked your profile, and saved favorites.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-stone-200/70 rounded-xl">
          {[
            { id: 'matches', label: `Matches (${matchCards.length})` },
            { id: 'received', label: `Likes You (${receivedList.length})` },
            { id: 'sent', label: `Sent (${sentList.length})` },
            { id: 'favorites', label: `Favorites (${favoriteList.length})` },
          ].map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id as typeof tab)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                tab === item.id ? 'bg-white text-[#2A1C19] shadow-sm' : 'text-stone-600 hover:text-[#2A1C19]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {tab === 'matches' &&
          (matchCards.length > 0 ? (
            matchCards.map(({ match, other }) => renderProfileCard(other, match))
          ) : (
            <div className="col-span-full bg-white border border-stone-200 rounded-2xl p-10 text-center text-sm text-stone-600">
              No matches yet. Visit Discover to connect with international members.
            </div>
          ))}
        {tab === 'received' &&
          (receivedList.length > 0 ? (
            receivedList.map((p) => renderProfileCard(p))
          ) : (
            <div className="col-span-full bg-white border border-stone-200 rounded-2xl p-10 text-center text-sm text-stone-600">
              No incoming likes recorded yet.
            </div>
          ))}
        {tab === 'sent' &&
          (sentList.length > 0 ? (
            sentList.map((p) => renderProfileCard(p))
          ) : (
            <div className="col-span-full bg-white border border-stone-200 rounded-2xl p-10 text-center text-sm text-stone-600">
              You have not liked any members yet.
            </div>
          ))}
        {tab === 'favorites' &&
          (favoriteList.length > 0 ? (
            favoriteList.map((p) => renderProfileCard(p))
          ) : (
            <div className="col-span-full bg-white border border-stone-200 rounded-2xl p-10 text-center text-sm text-stone-600">
              Bookmark profiles in Discover to save them to your Favorites.
            </div>
          ))}
      </div>
    </div>
  );
};
