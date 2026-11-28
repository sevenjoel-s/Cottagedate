import React from 'react';
import { ArrowRight, Globe2, Languages, MessageSquare, ShieldCheck, Video } from 'lucide-react';
import { AppPage, UILanguage } from '../types';
import { t } from '../utils/i18n';
import { FEATURED_EDITORIAL_MEMBERS } from '../utils/matching';
import { OnlineBadge } from './OnlineBadge';

interface LandingPageProps {
  lang: UILanguage;
  isSignedIn: boolean;
  onPrimaryAction: () => void;
  onNavigate: (page: AppPage) => void;
  onOpenInvite: () => void;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  lang,
  isSignedIn,
  onPrimaryAction,
  onNavigate,
  onOpenInvite,
}) => {
  return (
    <div className="bg-slate-50">
      {/* Hero Section (No "How It Works" block per user request) */}
      <section className="max-w-7xl mx-auto px-6 pt-12 pb-16 lg:pt-16 lg:pb-24">
        <div className="grid lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <div className="text-sm font-semibold text-rose-600 tracking-tight">
              COTTAGE International · 140+ Countries
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-[3.5rem] font-extrabold tracking-tight text-slate-950 leading-[1.08] text-balance">
              {t(lang, 'heroTitle')}
            </h1>
            <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
              {t(lang, 'heroSubtitle')}
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={onPrimaryAction}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-indigo-900 text-white font-semibold text-sm hover:bg-indigo-800 transition-colors cursor-pointer whitespace-nowrap"
              >
                {isSignedIn ? t(lang, 'discover') : t(lang, 'startMatching')}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onOpenInvite}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl border border-slate-300 bg-white text-slate-800 font-semibold text-sm hover:border-slate-400 transition-colors cursor-pointer whitespace-nowrap"
              >
                {t(lang, 'inviteFriends')}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-6 pt-6 border-t border-slate-200 max-w-lg">
              <div>
                <div className="text-2xl font-bold text-slate-950 tabular-nums">12+</div>
                <div className="text-xs text-slate-500">Live Chat Languages</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-slate-950 tabular-nums">HD</div>
                <div className="text-xs text-slate-500">Voice & Video Calls</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-slate-950 tabular-nums">24/7</div>
                <div className="text-xs text-slate-500">Verified Safety</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 flex">
            <div className="relative w-full rounded-2xl overflow-hidden border border-slate-200 bg-white min-h-[380px] lg:h-full">
              <img
                src="/src/assets/images/hero_cottage_couple_1795853937940.jpg"
                alt="International couple smiling over coffee on COTTAGE"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-6 text-white">
                <div className="text-xs font-medium text-amber-300">Live Translated Conversations</div>
                <div className="text-lg font-bold mt-1">
                  Speak in your native tongue—read seamlessly in theirs.
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Featured Global Members Preview */}
      <section className="bg-white border-y border-slate-200 py-16">
        <div className="max-w-7xl mx-auto px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-slate-950 tracking-tight">
                Meet Members Across Borders
              </h2>
              <p className="text-sm text-slate-600 mt-1.5">
                Verified profiles across Addis Ababa, Barcelona, Paris, Tokyo, and beyond.
              </p>
            </div>
            <button
              type="button"
              onClick={onPrimaryAction}
              className="text-sm font-semibold text-indigo-800 hover:text-indigo-950 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              Explore all profiles
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {FEATURED_EDITORIAL_MEMBERS.map((member) => (
              <div
                key={member.uid}
                className="group rounded-2xl border border-slate-200 bg-slate-50 overflow-hidden flex flex-col"
              >
                <div className="aspect-square overflow-hidden bg-slate-200 relative">
                  <img
                    src={member.photoUrl}
                    alt={member.displayName}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-slate-900">
                        {member.displayName}, {member.age}
                      </h3>
                      <OnlineBadge isOnline={member.isOnline} />
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {member.city}, {member.country} · {(member.languages || []).slice(0, 2).join(' / ')}
                    </div>
                    <p className="text-xs text-slate-600 mt-2 line-clamp-2 leading-relaxed">
                      {member.bio}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onPrimaryAction}
                    className="w-full py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                  >
                    Connect on COTTAGE
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Core Capabilities */}
      <section className="max-w-7xl mx-auto px-6 py-16">
        <div className="grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5">
            <img
              src="/assets/aistudio/Cottage_Dating_App_Branding_Mockup_1bafc62a.png"
              alt="COTTAGE Mobile & Web Platform Preview"
              className="w-full rounded-2xl border border-slate-200 shadow-sm object-cover"
            />
          </div>
          <div className="lg:col-span-7 grid sm:grid-cols-2 gap-6">
            <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-2">
              <Languages className="w-5 h-5 text-indigo-800" />
              <h3 className="text-base font-bold text-slate-900">01. Live Chat Translator</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Translate incoming messages and outgoing drafts across English, Amharic, Afaan Oromo, Arabic, French, Spanish, and more.
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-2">
              <Video className="w-5 h-5 text-rose-600" />
              <h3 className="text-base font-bold text-slate-900">02. Voice & Video Calling</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Direct peer-to-peer WebRTC voice and video calls built right into your match conversations.
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-2">
              <MessageSquare className="w-5 h-5 text-purple-700" />
              <h3 className="text-base font-bold text-slate-900">03. Rich Real-Time Messaging</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Share photos, voice notes, short videos, and thoughtful digital gifts with live read receipts.
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-white border border-slate-200 space-y-2">
              <ShieldCheck className="w-5 h-5 text-emerald-700" />
              <h3 className="text-base font-bold text-slate-900">04. Privacy-First Architecture</h3>
              <p className="text-sm text-slate-600 leading-relaxed">
                Personal contact details remain private while you browse, with instant blocking and safety moderation.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-12 rounded-2xl bg-indigo-950 text-white p-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-amber-300">
              <Globe2 className="w-4 h-4" />
              <span>Global Membership</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-bold">Ready to meet someone extraordinary?</h3>
            <p className="text-sm text-slate-300">
              Join verified members worldwide or explore our community travel & culture stories.
            </p>
          </div>
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('membership')}
              className="px-5 py-3 rounded-xl border border-white/25 text-sm font-semibold text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
            >
              View Plans
            </button>
            <button
              type="button"
              onClick={onPrimaryAction}
              className="px-6 py-3 rounded-xl bg-amber-400 text-slate-950 text-sm font-bold hover:bg-amber-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              {isSignedIn ? 'Open Discover' : 'Create Free Account'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
