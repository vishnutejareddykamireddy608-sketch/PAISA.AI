import React from 'react';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import type { NavRoute } from '../../types/finance';
import {
  getNavGroupLabelByRoute,
  getNavItemById,
} from '../../config/navigation';
import { Card } from '../ui/Card';
import { Button } from '../ui/Button';
import { PageHeader } from '../ui/PageHeader';

interface PlaceholderPageShellProps {
  route: NavRoute;
  onNavigate: (route: NavRoute) => void;
  onQuickAdd: () => void;
}

export function PlaceholderPageShell({
  route,
  onNavigate,
  onQuickAdd,
}: PlaceholderPageShellProps) {
  const item = getNavItemById(route);
  const groupLabel = getNavGroupLabelByRoute(route);
  const Icon = item.icon;

  return (
    <div className="space-y-6">
      <PageHeader
        section={groupLabel}
        title={item.label}
        description={item.shortDescription}
        actions={
          <Button variant="secondary" onClick={() => onNavigate('dashboard')}>
            Back to Dashboard
          </Button>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        <Card padding="lg" className="lg:col-span-8 flex flex-col justify-between gap-6">
          <div className="space-y-4">
            <div className="w-11 h-11 rounded-xl bg-[#d3ead8] border border-[#1f6b3a]/25 flex items-center justify-center text-[#1f6b3a]">
              <Icon className="w-5 h-5" />
            </div>

            <div>
              <h2 className="text-lg font-semibold text-[#0f3a20]">
                Module shell ready
              </h2>
              <p className="mt-1.5 text-sm text-[#3d6a4b] leading-relaxed max-w-xl">
                This route is connected to the global PAISA.AI navigation layout,
                search index, and state layer. Full interactive workflows for{' '}
                <span className="text-[#1d4a2d]">{item.label}</span> will build
                directly onto your existing rupee transactions and goals without
                altering saved data.
              </p>
            </div>

            {item.plannedHighlights && item.plannedHighlights.length > 0 && (
              <div className="pt-4 border-t border-[#d4e7d9] space-y-2.5">
                <p className="text-xs font-medium text-[#3d6a4b]">
                  Planned capabilities for this workspace
                </p>
                <ul className="space-y-2">
                  {item.plannedHighlights.map((point) => (
                    <li
                      key={point}
                      className="flex items-start gap-2.5 text-sm text-[#2d5a3d]"
                    >
                      <CheckCircle2 className="w-4 h-4 text-[#1f6b3a] mt-0.5 shrink-0" />
                      <span>{point}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3 pt-2">
            <Button variant="primary" onClick={onQuickAdd}>
              Add Transaction
            </Button>
            <Button variant="ghost" onClick={() => onNavigate('transactions')}>
              <span>View Transactions</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </Card>

        <Card padding="md" className="lg:col-span-4 space-y-4">
          <h3 className="text-sm font-semibold text-[#0f3a20]">
            Active modules available now
          </h3>
          <div className="divide-y divide-[#dcebe0]">
            {(
              [
                { id: 'dashboard', note: 'Live cash flow & KPIs' },
                { id: 'transactions', note: 'Full CRUD & CSV import' },
                { id: 'savings-studio', note: 'Goal progress & deposits' },
                { id: 'simulator', note: 'Exact 3/6/12m compound math' },
                { id: 'ai-assistant', note: 'Coach & voice interface' },
              ] as Array<{ id: NavRoute; note: string }>
            ).map((link) => {
              const target = getNavItemById(link.id);
              const LinkIcon = target.icon;
              return (
                <button
                  key={link.id}
                  type="button"
                  onClick={() => onNavigate(link.id)}
                  className="w-full py-3 first:pt-1 last:pb-1 flex items-center justify-between gap-3 text-left group cursor-pointer"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <LinkIcon className="w-4 h-4 text-[#0f3a20]0 group-hover:text-[#1f6b3a] transition-colors shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#1d4a2d] group-hover:text-[#0f3a20] truncate">
                        {target.label}
                      </p>
                      <p className="text-[11px] text-[#0f3a20]0 truncate">
                        {link.note}
                      </p>
                    </div>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-[#6d9178] group-hover:text-[#1f6b3a] transition-colors shrink-0" />
                </button>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}
