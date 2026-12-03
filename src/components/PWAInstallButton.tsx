import React, { useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

interface PWAInstallButtonProps {
  compact?: boolean;
  onOpenDownloadCenter?: () => void;
}

export const PWAInstallButton: React.FC<PWAInstallButtonProps> = ({
  compact = false,
  onOpenDownloadCenter,
}) => {
  const { canPrompt, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIosGuide, setShowIosGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  const handleClick = async () => {
    if (canPrompt) {
      await promptInstall();
      return;
    }
    if (isIOS) {
      setShowIosGuide(true);
      return;
    }
    if (onOpenDownloadCenter) {
      onOpenDownloadCenter();
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center gap-1.5 rounded-xl font-semibold transition-colors cursor-pointer touch-target ${
          compact
            ? 'px-2.5 py-2 text-xs bg-[#B43E46]/10 text-[#B43E46] hover:bg-[#B43E46]/20 dark:text-[#F4A259]'
            : 'px-3.5 py-2 text-xs bg-[#B43E46]/10 text-[#B43E46] hover:bg-[#B43E46]/20 dark:text-[#F4A259]'
        }`}
        title="Install COTTAGE App"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span>{canPrompt ? 'Install App' : 'Get App'}</span>
      </button>

      {showIosGuide && (
        <div
          className="fixed inset-0 z-50 bg-[#1A1210]/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setShowIosGuide(false)}
        >
          <div
            className="max-w-sm w-full bg-white dark:bg-[#261B18] rounded-3xl p-6 border border-[#B43E46]/15 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-base text-[#2A1C19] dark:text-white">
                Install COTTAGE on iPhone / iPad
              </h3>
              <button
                type="button"
                onClick={() => setShowIosGuide(false)}
                className="p-2 rounded-xl hover:bg-stone-100 dark:hover:bg-stone-800"
                aria-label="Close guide"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="text-sm text-stone-600 dark:text-stone-300 space-y-2.5 list-decimal pl-4">
              <li>
                Open this page in <strong>Safari</strong> on your iPhone or iPad.
              </li>
              <li className="flex items-center gap-1.5 flex-wrap">
                Tap the <Share className="w-4 h-4 text-[#B43E46] inline" /> <strong>Share</strong> button in Safari.
              </li>
              <li>
                Scroll down and tap <strong>Add to Home Screen</strong>, then confirm <strong>Add</strong>.
              </li>
            </ol>
            {onOpenDownloadCenter && (
              <button
                type="button"
                onClick={() => {
                  setShowIosGuide(false);
                  onOpenDownloadCenter();
                }}
                className="mt-5 w-full py-2.5 rounded-xl bg-[#B43E46] text-white text-sm font-bold hover:bg-[#963138]"
              >
                Open Full Download Center
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
};
