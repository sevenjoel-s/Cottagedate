import React, { useState } from 'react';
import { Check, Copy, Mail, MessageCircle, Send, Share2 } from 'lucide-react';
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

  return (
    <footer className="bg-gradient-to-br from-[#2E1918] via-[#4A2220] to-[#1D1211] text-stone-200 border-t border-white/10">
      <div className="max-w-7xl mx-auto px-6 py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10">
          {/* Brand & Mission */}
          <div className="md:col-span-4 space-y-4">
            <div className="flex items-center gap-3">
              <img
                src="/assets/aistudio/Cottage_Dating_App_icon-removebg-preview_b4e69f69.png"
                alt="COTTAGE"
                width={44}
                height={44}
                loading="lazy"
                className="w-11 h-11 rounded-xl object-contain bg-white/10 p-1"
              />
              <div>
                <div className="text-xl font-bold tracking-tight text-white">COTTAGE</div>
                <div className="text-xs text-[#F4A259]">Meet People. Build Connections. Find Your Story.</div>
              </div>
            </div>
            <p className="text-sm text-stone-300 leading-relaxed max-w-sm">
              Connecting thoughtful people across continents with real-time translated chat, live voice & video calls, and verified community profiles.
            </p>
            <div className="pt-2">
              <div className="text-xs font-semibold text-stone-400 mb-2.5">Share COTTAGE</div>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href={`https://wa.me/?text=${encodeURIComponent(shareMsg)}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-emerald-600/90 hover:bg-emerald-500 text-white text-xs font-semibold transition-colors"
                >
                  <MessageCircle className="w-3.5 h-3.5" />
                  WhatsApp
                </a>
                <a
                  href={`https://t.me/share/url?url=${encodeURIComponent(shareUrl)}&text=${encodeURIComponent('Join me on COTTAGE!')}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-sky-600/90 hover:bg-sky-500 text-white text-xs font-semibold transition-colors"
                >
                  <Send className="w-3.5 h-3.5" />
                  Telegram
                </a>
                <a
                  href={`mailto:?subject=${encodeURIComponent('Join me on COTTAGE')}&body=${encodeURIComponent(shareMsg)}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors"
                >
                  <Mail className="w-3.5 h-3.5" />
                  Email
                </a>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                  {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  {copied ? 'Copied' : 'Copy Link'}
                </button>
              </div>
            </div>
          </div>

          {/* Navigation Columns */}
          <div className="md:col-span-2 space-y-3">
            <h4 className="text-sm font-semibold text-white">Platform</h4>
            <ul className="space-y-2 text-sm text-stone-300">
              <li>
                <button type="button" onClick={() => onNavigate('home')} className="hover:text-white transition-colors cursor-pointer">
                  Home
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('features')} className="hover:text-white transition-colors cursor-pointer">
                  Dating Features
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('discover')} className="hover:text-white transition-colors cursor-pointer">
                  Discover Members
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('community')} className="hover:text-white transition-colors cursor-pointer">
                  Community Stories
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('membership')} className="hover:text-white transition-colors cursor-pointer">
                  Membership Plans
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('download')} className="hover:text-white transition-colors cursor-pointer">
                  Download App
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h4 className="text-sm font-semibold text-white">Company & Guides</h4>
            <ul className="space-y-2 text-sm text-stone-300">
              <li>
                <button type="button" onClick={() => onNavigate('about')} className="hover:text-white transition-colors cursor-pointer">
                  About COTTAGE
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('contact')} className="hover:text-white transition-colors cursor-pointer">
                  Contact Us
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('safety')} className="hover:text-white transition-colors cursor-pointer">
                  Safety & Verification
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('blog')} className="hover:text-white transition-colors cursor-pointer">
                  International Dating Journal
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('advertise')} className="hover:text-white transition-colors cursor-pointer">
                  Advertise With Us
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('privacy')} className="hover:text-white transition-colors cursor-pointer">
                  Privacy Policy
                </button>
              </li>
              <li>
                <button type="button" onClick={() => onNavigate('terms')} className="hover:text-white transition-colors cursor-pointer">
                  Terms of Service
                </button>
              </li>
            </ul>
            <div className="pt-2 border-t border-white/10">
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#F4A259] mb-1.5">
                Local Guides
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-stone-300">
                <a
                  href="/dating/ethiopia"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('local_seo', 'ethiopia');
                  }}
                  className="hover:text-white transition-colors"
                >
                  Ethiopia
                </a>
                <a
                  href="/dating/addis-ababa"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('local_seo', 'addis-ababa');
                  }}
                  className="hover:text-white transition-colors"
                >
                  Addis Ababa
                </a>
                <a
                  href="/dating/nairobi"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('local_seo', 'nairobi');
                  }}
                  className="hover:text-white transition-colors"
                >
                  Nairobi
                </a>
                <a
                  href="/dating/london"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('local_seo', 'london');
                  }}
                  className="hover:text-white transition-colors"
                >
                  London
                </a>
              </div>
            </div>
          </div>

          {/* QR Code Invite Card */}
          <div className="md:col-span-3 flex flex-col items-start md:items-end justify-between">
            <div className="bg-white/10 border border-white/15 rounded-2xl p-4 flex items-center gap-4 w-full md:w-auto">
              <img
                src="/assets/aistudio/COTTAGE-qrcode_5456e33a.png"
                alt="Scan COTTAGE QR code"
                width={80}
                height={80}
                loading="lazy"
                className="w-20 h-20 rounded-xl bg-white p-1.5 object-contain shrink-0"
              />
              <div className="space-y-2">
                <div className="text-sm font-semibold text-white">Scan & Join</div>
                <p className="text-xs text-stone-300 max-w-[160px]">
                  Share this QR code or generate a custom invite link.
                </p>
                <button
                  type="button"
                  onClick={onOpenInvite}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#F4A259] hover:text-amber-200 cursor-pointer"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  Generate Invite Link
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-stone-400">
          <div>© {new Date().getFullYear()} COTTAGE International. All rights reserved.</div>
          <div className="flex items-center gap-4">
            <span>18+ Verified Community</span>
            <span aria-hidden="true">·</span>
            <span>End-to-End Signaling Privacy</span>
          </div>
        </div>
      </div>
    </footer>
  );
};
