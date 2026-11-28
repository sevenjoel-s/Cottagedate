import React, { useState } from 'react';
import { Check, Copy, Mail, MessageCircle, Send, Share2, X } from 'lucide-react';

interface ShareInviteModalProps {
  isOpen: boolean;
  onClose: () => void;
  uid?: string | null;
  customMessage?: string;
}

export const ShareInviteModal: React.FC<ShareInviteModalProps> = ({
  isOpen,
  onClose,
  uid,
  customMessage,
}) => {
  const [copied, setCopied] = useState(false);

  if (!isOpen) return null;

  const baseOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://cottage.app';
  const inviteCode = uid ? uid.slice(0, 10) : 'COTTAGE2026';
  const inviteUrl = `${baseOrigin}/?ref=${encodeURIComponent(inviteCode)}`;
  const shareText =
    customMessage ||
    'Join me on COTTAGE — an international dating & social network with live chat translation and video calls!';
  const fullShareBody = `${shareText} ${inviteUrl}`;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(inviteUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
    } catch {
      // Fallback
    }
  };

  const shareChannels = [
    {
      name: 'WhatsApp',
      href: `https://wa.me/?text=${encodeURIComponent(fullShareBody)}`,
      className: 'bg-emerald-600 hover:bg-emerald-700 text-white',
      icon: MessageCircle,
    },
    {
      name: 'Telegram',
      href: `https://t.me/share/url?url=${encodeURIComponent(inviteUrl)}&text=${encodeURIComponent(shareText)}`,
      className: 'bg-sky-600 hover:bg-sky-700 text-white',
      icon: Send,
    },
    {
      name: 'Email',
      href: `mailto:?subject=${encodeURIComponent('Join me on COTTAGE')}&body=${encodeURIComponent(fullShareBody)}`,
      className: 'bg-indigo-700 hover:bg-indigo-800 text-white',
      icon: Mail,
    },
    {
      name: 'SMS',
      href: `sms:?&body=${encodeURIComponent(fullShareBody)}`,
      className: 'bg-slate-800 hover:bg-slate-900 text-white',
      icon: MessageCircle,
    },
    {
      name: 'Facebook',
      href: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(inviteUrl)}`,
      className: 'bg-blue-600 hover:bg-blue-700 text-white',
      icon: Share2,
    },
    {
      name: 'X / Twitter',
      href: `https://twitter.com/intent/tweet?text=${encodeURIComponent(shareText)}&url=${encodeURIComponent(inviteUrl)}`,
      className: 'bg-neutral-900 hover:bg-black text-white',
      icon: Share2,
    },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl border border-slate-200 max-w-md w-full p-6 shadow-2xl relative">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close invite modal"
          className="absolute top-4 right-4 p-2 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-center space-y-2 mb-5">
          <h3 className="text-xl font-bold text-slate-900">Invite Friends to COTTAGE</h3>
          <p className="text-sm text-slate-600">
            Generate your personal invite link or let friends scan the COTTAGE QR code.
          </p>
        </div>

        <div className="flex flex-col items-center justify-center p-4 bg-slate-50 rounded-2xl border border-slate-200 mb-5">
          <img
            src="/assets/aistudio/COTTAGE-qrcode_5456e33a.png"
            alt="COTTAGE QR Code"
            className="w-40 h-40 object-contain rounded-lg bg-white p-2 border border-slate-200"
          />
          <span className="text-xs text-slate-500 mt-2">
            Invite Code: <strong className="text-slate-900">{inviteCode}</strong>
          </span>
        </div>

        <div className="flex items-center gap-2 mb-5">
          <input
            type="text"
            readOnly
            value={inviteUrl}
            className="flex-1 px-3 py-2 rounded-xl border border-slate-300 bg-slate-50 text-xs text-slate-700 font-mono truncate"
          />
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-indigo-900 text-white text-xs font-semibold hover:bg-indigo-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied' : 'Copy Link'}
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
          {shareChannels.map((ch) => {
            const Icon = ch.icon;
            return (
              <a
                key={ch.name}
                href={ch.href}
                target="_blank"
                rel="noopener noreferrer"
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl text-xs font-semibold transition-colors ${ch.className}`}
              >
                <Icon className="w-3.5 h-3.5" />
                {ch.name}
              </a>
            );
          })}
        </div>
      </div>
    </div>
  );
};
