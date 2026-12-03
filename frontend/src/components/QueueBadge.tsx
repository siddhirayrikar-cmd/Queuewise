import React from 'react';
import { WaitEstimate } from '../types';

interface QueueBadgeProps {
  loadLevel: WaitEstimate['loadLevel'];
  label: string;
}

export const QueueBadge: React.FC<QueueBadgeProps> = ({ loadLevel, label }) => {
  const styles: Record<WaitEstimate['loadLevel'], string> = {
    LOW: 'bg-emerald-50 text-emerald-800 border-emerald-200',
    MODERATE: 'bg-amber-50 text-amber-800 border-amber-200',
    HIGH: 'bg-rose-50 text-rose-800 border-rose-200',
    CLOSED: 'bg-slate-100 text-slate-600 border-slate-300',
  };

  const dotStyles: Record<WaitEstimate['loadLevel'], string> = {
    LOW: 'bg-emerald-600',
    MODERATE: 'bg-amber-600',
    HIGH: 'bg-rose-600',
    CLOSED: 'bg-slate-400',
  };

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-xs font-medium border ${styles[loadLevel]}`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${dotStyles[loadLevel]}`} />
      {label}
    </span>
  );
};
