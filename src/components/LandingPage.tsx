import React from 'react';
import { ArrowRight, Globe2, Languages, LayoutDashboard, MessageSquare, ShieldCheck, Video } from 'lucide-react';
import { AdCampaign, AdNetworkSettings, AdPlacement, AppPage, UILanguage } from '../types';
import { t } from '../utils/i18n';
import { FEATURED_EDITORIAL_MEMBERS } from '../utils/matching';
import { OnlineBadge } from './OnlineBadge';
import { AdSlot } from './AdSlot';

interface LandingPageProps {
  lang: UILanguage;
  isSignedIn: boolean;
  isAdmin?: boolean;
  displayName?: string;
  onPrimaryAction: () => void;
  onGoToDashboard?: () => void;
  onNavigate: (page: AppPage) => void;
  onOpenInvite: () => void;
  adPlacements?: AdPlacement[];
  adCampaigns?: AdCampaign[];
  adNetworkSettings?: AdNetworkSettings | null;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  lang,
  isSignedIn,
  isAdmin = false,
  displayName = '',
  onPrimaryAction,
  onGoToDashboard,
  onNavigate,
  onOpenInvite,
  adPlacements = [],
  adCampaigns = [],
  adNetworkSettings = null,
}) => {
  return (
    <div className="bg-[#FBF8F5]">
      {isSignedIn && (
        <div className="bg-white border-b border-stone-200">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-[#B43E46]/10 text-[#B43E46] shrink-0">
                <LayoutDashboard className="w-4 h-4" />
              </span>
              <div>
                <div className="text-sm sm:text-base font-bold text-[#2A1C19]">
                  Welcome back on COTTAGE{displayName ? `, ${displayName}` : ''}
                </div>
                <div className="text-xs text-stone-600">
                  {isAdmin
                    ? 'Your administrator control center and live platform tools are ready.'
                    : 'Your matches, live translated messages, and community feed are ready.'}
                </div>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onGoToDashboard || onPrimaryAction}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#B43E46] text-white text-xs sm:text-sm font-bold hover:bg-[#963138] transition-colors cursor-pointer touch-target"
              >
                <LayoutDashboard className="w-4 h-4" />
                Go to Dashboard
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-stone-300 bg-[#FBF8F5] text-[#2A1C19] text-xs font-semibold hover:bg-stone-100 transition-colors cursor-pointer touch-target"
              >
                My Profile &amp; Files
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Hero Section (No "How It Works" block per user request) */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 pt-10 pb-14 lg:pt-16 lg:pb-24">
        <div className="grid lg:grid-cols-12 gap-10 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
            <div className="text-sm font-semibold text-[#C84B31] tracking-tight">
              COTTAGE International · 140+ Countries
            </div>
            <h1 className="text-4xl sm:text-5xl lg:text-[3.5rem] font-extrabold tracking-tight text-[#2A1C19] leading-[1.08] text-balance">
              {t(lang, 'heroTitle')}
            </h1>
            <p className="text-base sm:text-lg text-stone-600 leading-relaxed max-w-xl">
              {t(lang, 'heroSubtitle')}
            </p>
            <div className="flex flex-wrap items-center gap-3 sm:gap-4 pt-2">
              <button
                type="button"
                onClick={onPrimaryAction}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-xl bg-[#B43E46] text-white font-semibold text-sm hover:bg-[#963138] transition-colors cursor-pointer whitespace-nowrap touch-target"
              >
                {isSignedIn ? t(lang, 'discover') : t(lang, 'startMatching')}
                <ArrowRight className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={onOpenInvite}
                className="inline-flex items-center gap-2 px-5 py-3.5 rounded-xl border border-stone-300 bg-white text-[#2A1C19] font-semibold text-sm hover:border-stone-400 hover:bg-stone-50 transition-colors cursor-pointer whitespace-nowrap touch-target"
              >
                {t(lang, 'inviteFriends')}
              </button>
            </div>

            <div className="grid grid-cols-3 gap-4 sm:gap-6 pt-6 border-t border-stone-200 max-w-lg">
              <div>
                <div className="text-2xl font-bold text-[#2A1C19] tabular-nums">12+</div>
                <div className="text-xs text-stone-500">Live Chat Languages</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-[#2A1C19] tabular-nums">HD</div>
                <div className="text-xs text-stone-500">Voice & Video Calls</div>
              </div>
              <div>
                <div className="text-2xl font-bold text-[#2A1C19] tabular-nums">24/7</div>
                <div className="text-xs text-stone-500">Verified Safety</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 flex">
            <div className="relative w-full rounded-2xl overflow-hidden border border-stone-200 bg-white min-h-[320px] sm:min-h-[380px] lg:h-full">
              <img
                src="/src/assets/images/hero_cottage_couple_1795853937940.jpg"
                alt="International couple smiling over coffee on COTTAGE"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#1A1210]/85 via-[#2A1C19]/45 to-transparent p-6 text-white">
                <div className="text-xs font-medium text-[#F4A259]">Live Translated Conversations</div>
                <div className="text-lg font-bold mt-1">
                  Speak in your native tongue—read seamlessly in theirs.
                </div>
              </div>
            </div>
          </div>
        </div>

        <AdSlot
          slotKey="homepage_hero"
          placements={adPlacements}
          campaigns={adCampaigns}
          adNetworkSettings={adNetworkSettings}
          className="mt-8"
        />
      </section>

      {/* Featured Global Members Preview */}
      <section className="bg-white border-y border-stone-200 py-14 sm:py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
            <div>
              <h2 className="text-2xl sm:text-3xl font-bold text-[#2A1C19] tracking-tight">
                Meet Members Across Borders
              </h2>
              <p className="text-sm text-stone-600 mt-1.5">
                Verified profiles across Addis Ababa, Barcelona, Paris, Tokyo, and beyond.
              </p>
            </div>
            <button
              type="button"
              onClick={onPrimaryAction}
              className="text-sm font-semibold text-[#B43E46] hover:text-[#963138] inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              Explore all profiles
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {FEATURED_EDITORIAL_MEMBERS.map((member) => (
              <div
                key={member.uid}
                className="group rounded-2xl border border-stone-200 bg-[#FBF8F5] overflow-hidden flex flex-col"
              >
                <div className="aspect-square overflow-hidden bg-stone-200 relative">
                  <img
                    src={member.photoUrl}
                    alt={member.displayName}
                    className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                  />
                </div>
                <div className="p-4 flex-1 flex flex-col justify-between space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="text-base font-bold text-[#2A1C19]">
                        {member.displayName}, {member.age}
                      </h3>
                      <OnlineBadge isOnline={member.isOnline} />
                    </div>
                    <div className="text-xs text-stone-500 mt-0.5">
                      {member.city}, {member.country} · {(member.languages || []).slice(0, 2).join(' / ')}
                    </div>
                    <p className="text-xs text-stone-600 mt-2 line-clamp-2 leading-relaxed">
                      {member.bio}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={onPrimaryAction}
                    className="w-full py-2 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-[#2A1C19] hover:bg-stone-100 transition-colors cursor-pointer"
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
      <section className="max-w-7xl mx-auto px-4 sm:px-6 py-14 sm:py-16">
        <AdSlot
          slotKey="middle_content"
          placements={adPlacements}
          campaigns={adCampaigns}
          adNetworkSettings={adNetworkSettings}
          className="mb-10"
        />
        <AdSlot
          slotKey="video_banner"
          placements={adPlacements}
          campaigns={adCampaigns}
          adNetworkSettings={adNetworkSettings}
          className="mb-10"
        />
        <div className="grid lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-5">
            <img
              src="/assets/aistudio/Cottage_Dating_App_Branding_Mockup_1bafc62a.png"
              alt="COTTAGE Mobile & Web Platform Preview"
              className="w-full rounded-2xl border border-stone-200 shadow-sm object-cover"
            />
          </div>
          <div className="lg:col-span-7 grid sm:grid-cols-2 gap-6">
            <div className="p-5 rounded-2xl bg-white border border-stone-200 space-y-2">
              <Languages className="w-5 h-5 text-[#B43E46]" />
              <h3 className="text-base font-bold text-[#2A1C19]">01. Live Chat Translator</h3>
              <p className="text-sm text-stone-600 leading-relaxed">
                Translate incoming messages and outgoing drafts across English, Amharic, Afaan Oromo, Arabic, French, Spanish, and more.
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-white border border-stone-200 space-y-2">
              <Video className="w-5 h-5 text-[#E86F52]" />
              <h3 className="text-base font-bold text-[#2A1C19]">02. Voice & Video Calling</h3>
              <p className="text-sm text-stone-600 leading-relaxed">
                Direct peer-to-peer WebRTC voice and video calls built right into your match conversations.
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-white border border-stone-200 space-y-2">
              <MessageSquare className="w-5 h-5 text-[#C84B31]" />
              <h3 className="text-base font-bold text-[#2A1C19]">03. Rich Real-Time Messaging</h3>
              <p className="text-sm text-stone-600 leading-relaxed">
                Share photos, voice notes, short videos, and thoughtful digital gifts with live read receipts.
              </p>
            </div>
            <div className="p-5 rounded-2xl bg-white border border-stone-200 space-y-2">
              <ShieldCheck className="w-5 h-5 text-emerald-700" />
              <h3 className="text-base font-bold text-[#2A1C19]">04. Privacy-First Architecture</h3>
              <p className="text-sm text-stone-600 leading-relaxed">
                Personal contact details remain private while you browse, with instant blocking and safety moderation.
              </p>
            </div>
          </div>
        </div>

        <div className="mt-12 rounded-2xl bg-gradient-to-br from-[#2E1918] via-[#4A2220] to-[#1D1211] text-white p-8 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs font-semibold text-[#F4A259]">
              <Globe2 className="w-4 h-4" />
              <span>Global Membership</span>
            </div>
            <h3 className="text-xl sm:text-2xl font-bold">Ready to meet someone extraordinary?</h3>
            <p className="text-sm text-stone-300">
              Start free with instant profile discovery, or upgrade anytime for unlimited translated chat and calls.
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
              className="px-6 py-3 rounded-xl bg-[#F4A259] text-[#2A1C19] text-sm font-bold hover:bg-[#e59347] transition-colors cursor-pointer whitespace-nowrap"
            >
              {isSignedIn ? 'Open Discover' : 'Create Free Account'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
