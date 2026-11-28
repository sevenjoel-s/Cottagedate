import React, { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { PublicProfile } from '../types';
import { OnlineBadge } from './OnlineBadge';

interface GlobalSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  profiles: PublicProfile[];
  currentUserUid?: string | null;
  onSelectMember: (member: PublicProfile) => void;
}

export const GlobalSearchModal: React.FC<GlobalSearchModalProps> = ({
  isOpen,
  onClose,
  profiles,
  currentUserUid,
  onSelectMember,
}) => {
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return profiles
      .filter((p) => {
        if (p.uid === currentUserUid || p.isHidden) return false;
        if (!q) return true;
        return (
          p.displayName.toLowerCase().includes(q) ||
          p.country.toLowerCase().includes(q) ||
          (p.city || '').toLowerCase().includes(q) ||
          (p.languages || []).some((l) => l.toLowerCase().includes(q)) ||
          (p.interests || []).some((i) => i.toLowerCase().includes(q))
        );
      })
      .slice(0, 12);
  }, [profiles, currentUserUid, query]);

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-start justify-center p-4 pt-20">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-2xl w-full shadow-2xl overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex items-center gap-3">
          <Search className="w-5 h-5 text-slate-400 shrink-0" />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search members by name, country, city, language, or interest..."
            className="flex-1 text-sm text-slate-900 focus:outline-none"
          />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close search"
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="max-h-96 overflow-y-auto divide-y divide-slate-100">
          {results.length === 0 ? (
            <div className="p-8 text-center text-sm text-slate-500">
              No matching members found.
            </div>
          ) : (
            results.map((member) => (
              <button
                key={member.uid}
                type="button"
                onClick={() => {
                  onSelectMember(member);
                  onClose();
                }}
                className="w-full px-4 py-3 flex items-center justify-between gap-4 hover:bg-slate-50 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <img
                    src={
                      member.photoUrl ||
                      '/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png'
                    }
                    alt={member.displayName}
                    className="w-11 h-11 rounded-xl object-cover shrink-0 border border-slate-200"
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate">
                      {member.displayName}, {member.age}
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {member.city ? `${member.city}, ` : ''}{member.country} ·{' '}
                      {(member.languages || []).join(', ')}
                    </div>
                  </div>
                </div>
                <OnlineBadge isOnline={member.isOnline} />
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
