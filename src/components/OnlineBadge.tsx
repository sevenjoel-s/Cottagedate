import React from 'react';

interface OnlineBadgeProps {
  isOnline: boolean;
  size?: 'sm' | 'md';
  onlineLabel?: string;
  offlineLabel?: string;
}

export const OnlineBadge: React.FC<OnlineBadgeProps> = ({
  isOnline,
  size = 'sm',
  onlineLabel = 'Online',
  offlineLabel = 'Offline',
}) => {
  return (
    <span
      className={`inline-flex items-center gap-1.5 font-medium whitespace-nowrap shrink-0 ${
        size === 'sm' ? 'text-xs' : 'text-sm'
      } ${isOnline ? 'text-emerald-700' : 'text-slate-500'}`}
    >
      <span
        className={`inline-block rounded-full ${
          size === 'sm' ? 'w-2 h-2' : 'w-2.5 h-2.5'
        } ${isOnline ? 'bg-emerald-500' : 'bg-slate-400'}`}
        aria-hidden="true"
      />
      <span>{isOnline ? onlineLabel : offlineLabel}</span>
    </span>
  );
};
