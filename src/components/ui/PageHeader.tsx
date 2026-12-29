import React from 'react';

interface PageHeaderProps {
  section?: string;
  title: string;
  description: string;
  actions?: React.ReactNode;
}

export function PageHeader({
  section,
  title,
  description,
  actions,
}: PageHeaderProps) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-1">
      <div className="min-w-0">
        {section && (
          <p className="text-xs font-semibold text-[#1f6b3a] mb-1">
            {section}
          </p>
        )}
        <h1 className="text-2xl sm:text-[26px] font-semibold text-[#0f3a20] tracking-tight">
          {title}
        </h1>
        <p className="mt-1 text-sm text-[#3d6a4b] max-w-2xl">{description}</p>
      </div>
      {actions && (
        <div className="flex items-center gap-2.5 shrink-0">{actions}</div>
      )}
    </div>
  );
}
