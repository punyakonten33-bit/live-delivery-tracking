import React from 'react';
import { Layers } from 'lucide-react';

interface ModulePlaceholderPageProps {
  title: string;
  description: string;
  phase: string;
}

export const ModulePlaceholderPage: React.FC<ModulePlaceholderPageProps> = ({
  title,
  description,
  phase,
}) => {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600">
        <Layers className="h-6 w-6" />
      </div>
      <span className="rounded-full bg-slate-100 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-slate-600">
        {phase}
      </span>
      <h1 className="mt-3 text-xl font-extrabold text-slate-900">{title}</h1>
      <p className="mt-1.5 max-w-md text-xs leading-relaxed text-slate-500">
        {description}
      </p>
    </div>
  );
};
