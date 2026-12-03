import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/usePWAInstall';

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();

  if (isOnline) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-5 sm:max-w-sm z-50 bg-[#2A1C19] text-white px-4 py-3 rounded-2xl shadow-xl border border-[#F4A259]/35 flex items-center gap-3 text-xs font-medium"
    >
      <WifiOff className="w-4 h-4 text-[#F4A259] shrink-0" />
      <span>You are offline. Live chat, translation, and calls will resume automatically when connected.</span>
    </div>
  );
};
