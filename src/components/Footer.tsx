import React, { useState } from 'react';
import { Check, Copy, Mail, MessageCircle, QrCode, Send } from 'lucide-react';
import { AppPage } from '../types';

interface FooterProps {
  onNavigate: (page: AppPage, slug?: string) => void;
  onOpenInvite: () => void;
  uid?: string | null;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate, onOpenInvite, uid }) => {
  const [copied, setCopied] = useState(false);

  const origin = typeof window !== 'undefined' ? window.location.origin : 'https://cottage.app';
  const shareUrl = uid ? `${origin}/?ref=${encodeURIComponent(uid.slice(0, 10))}` : origin;
  const shareMsg = `Join me on COTTAGE — international dating & social networking with live chat translation! ${shareUrl}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // ignore
    }
  };

  const navLinkClass =
    'text-xs text-stone-300 hover:text-white hover:underline underline-offset-4 transition-colors duration-150 whitespace-nowrap cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4A259] rounded';

  const shareBtnClass =
    'inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/12 bg-white/[0.04] hover:bg-white/[0.1] hover:border-white/25 text-stone-100 text-xs font-medium transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4A259]';

  return (
    <footer className="bg-[#1E1312] text-stone-200 border-t border-[#E86F52]/25">
      <div className="max-w-7xl mx-auto px-6 py-6">
        {/* Top Row: Compact Brand Lockup + Share & Invite Actions */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-5 border-b border-white/10">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png"
              alt="COTTAGE"
              width={36}
              height={36}
              loading="lazy"
              referrerPolicy="no-referrer"
              className="w-9 h-9 rounded-lg object-contain bg-white/10 p-1 shrink-0"
            />
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
                <span className="text-base font-bold tracking-tight text-white">COTTAGE</span>
                <span className="text-xs text-[#F4A259]">Meet People. Build Connections.</span>
              </div>
              <p className="text-xs text-stone-400 truncate max-w-md">
                International dating with real-time translated chat, live calls & verified safety.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(shareMsg)}`}
              target="_blank"
              rel="noopener noreferrer"
              className={shareBtnClass}
              aria-label="Share on WhatsApp"
            >
              <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
              WhatsApp
            </a>
            <a
              href={`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent('Join me on COTTAGE!')}`}
              target="_blank"
              rel="noopener noreferrer"
              className={shareBtnClass}
              aria-label="Share on Telegram"
            >
              <Send className="w-3.5 h-3.5 text-sky-400" />
              Telegram
            </a>
            <a
              href={`mailto:?subject=${encodeURIComponent('Join me on COTTAGE')}&body=${encodeURIComponent(shareMsg)}`}
              className={shareBtnClass}
              aria-label="Share via Email"
            >
              <Mail className="w-3.5 h-3.5 text-stone-300" />
              Email
            </a>
            <button type="button" onClick={handleCopy} className={shareBtnClass}>
              {copied ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-stone-300" />
              )}
              {copied ? 'Copied' : 'Copy Link'}
            </button>
            <button
              type="button"
              onClick={onOpenInvite}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#B43E46] hover:bg-[#C84B31] text-white text-xs font-semibold transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#F4A259]"
            >
              <QrCode className="w-3.5 h-3.5" />
              Invite & QR
            </button>
          </div>
        </div>

        {/* Middle Row: Compact Multi-Group Typographic Navigation */}
        <div className="py-4 grid grid-cols-1 md:grid-cols-12 gap-y-3 gap-x-6">
          <div className="md:col-span-5 space-y-1.5">
            <div className="text-xs font-semibold text-white">Platform</div>
            <nav aria-label="Platform navigation" className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <button type="button" onClick={() => onNavigate('home')} className={navLinkClass}>
                Home
              </button>
              <button type="button" onClick={() => onNavigate('features')} className={navLinkClass}>
                Dating Features
              </button>
              <button type="button" onClick={() => onNavigate('discover')} className={navLinkClass}>
                Discover
              </button>
              <button type="button" onClick={() => onNavigate('community')} className={navLinkClass}>
                Stories
              </button>
              <button type="button" onClick={() => onNavigate('membership')} className={navLinkClass}>
                Membership
              </button>
              <button type="button" onClick={() => onNavigate('download')} className={navLinkClass}>
                Download App
              </button>
            </nav>
          </div>

          <div className="md:col-span-4 space-y-1.5">
            <div className="text-xs font-semibold text-white">Company & Legal</div>
            <nav aria-label="Company and legal navigation" className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <button type="button" onClick={() => onNavigate('about')} className={navLinkClass}>
                About
              </button>
              <button type="button" onClick={() => onNavigate('contact')} className={navLinkClass}>
                Contact
              </button>
              <button type="button" onClick={() => onNavigate('safety')} className={navLinkClass}>
                Safety
              </button>
              <button type="button" onClick={() => onNavigate('blog')} className={navLinkClass}>
                Dating Journal
              </button>
              <button type="button" onClick={() => onNavigate('advertise')} className={navLinkClass}>
                Advertise
              </button>
              <button type="button" onClick={() => onNavigate('privacy')} className={navLinkClass}>
                Privacy
              </button>
              <button type="button" onClick={() => onNavigate('terms')} className={navLinkClass}>
                Terms
              </button>
            </nav>
          </div>

          <div className="md:col-span-3 space-y-1.5">
            <div className="text-xs font-semibold text-[#F4A259]">Local Guides</div>
            <nav aria-label="Local dating guides" className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
              <a
                href="/dating/ethiopia"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('local_seo', 'ethiopia');
                }}
                className={navLinkClass}
              >
                Ethiopia
              </a>
              <a
                href="/dating/addis-ababa"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('local_seo', 'addis-ababa');
                }}
                className={navLinkClass}
              >
                Addis Ababa
              </a>
              <a
                href="/dating/nairobi"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('local_seo', 'nairobi');
                }}
                className={navLinkClass}
              >
                Nairobi
              </a>
              <a
                href="/dating/london"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('local_seo', 'london');
                }}
                className={navLinkClass}
              >
                London
              </a>
            </nav>
          </div>
        </div>

        {/* Bottom Legal & Privacy Row */}
        <div className="pt-4 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-2 text-xs text-stone-400">
          <div>© {new Date().getFullYear()} COTTAGE International. All rights reserved.</div>
          <div className="flex items-center gap-2">
            <span>18+ Verified Community</span>
            <span aria-hidden="true">·</span>
            <span>End-to-End Signaling Privacy</span>
          </div>
        </div>
      </div>
    </footer>
  );
};

