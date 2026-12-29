import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Sparkles,
  X,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type { NavRoute } from '../../types/finance';
import { NAVIGATION_GROUPS } from '../../config/navigation';
import { USER_PROFILE } from '../../data/seedData';

interface SidebarProps {
  activeRoute: NavRoute;
  onSelectRoute: (route: NavRoute) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  onResetDemo: () => void;
  onOpenIntro?: () => void;
}

export function BrandMark({ showWordmark = true }: { showWordmark?: boolean }) {
  if (!showWordmark) {
    return (
      <span className="font-['Anton',Impact,sans-serif] text-[20px] font-normal tracking-[0.02em] text-[#0f3a20] leading-none uppercase">
        P<span className="text-[#1f6b3a]">.</span>
      </span>
    );
  }
  return (
    <span className="block font-['Anton',Impact,sans-serif] text-[22px] font-normal tracking-[0.03em] text-[#0f3a20] leading-none whitespace-nowrap uppercase">
      PAISA<span className="text-[#1f6b3a]">.AI</span>
    </span>
  );
}

interface TooltipState {
  label: string;
  top: number;
  left: number;
}

function SidebarInner({
  activeRoute,
  onSelectRoute,
  collapsed,
  onToggleCollapse,
  onCloseMobile,
  onResetDemo,
  onOpenIntro,
  isMobile = false,
}: SidebarProps & { isMobile?: boolean }) {
  const [tooltip, setTooltip] = useState<TooltipState | null>(null);
  const compact = !isMobile && collapsed;

  const showTooltip = (
    e: React.MouseEvent<HTMLButtonElement> | React.FocusEvent<HTMLButtonElement>,
    label: string
  ) => {
    if (!compact) return;
    const rect = e.currentTarget.getBoundingClientRect();
    setTooltip({
      label,
      top: rect.top + rect.height / 2,
      left: rect.right + 12,
    });
  };

  const hideTooltip = () => setTooltip(null);

  return (
    <div
      className={`flex h-full flex-col bg-[#f4faf5] border-r border-[#c8dfd0] ${
        isMobile ? '' : 'lg:rounded-tl-[28px]'
      }`}
    >
      {/* Mobile Header / Desktop Slim Collapse Row */}
      {isMobile ? (
        <div className="flex items-center justify-between px-4 shrink-0 h-[62px] border-b border-[#d4e7d9]">
          <button
            type="button"
            onClick={() => {
              onOpenIntro?.();
              onCloseMobile();
            }}
            title="View opening showcase"
            className="cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1f6b3a] rounded-lg"
          >
            <BrandMark showWordmark />
          </button>
          <button
            type="button"
            onClick={onCloseMobile}
            aria-label="Close navigation menu"
            className="p-2 rounded-lg text-[#3d6a4b] hover:text-[#0f3a20] hover:bg-[#d3ead8] transition-colors shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      ) : (
        <div
          className={`flex items-center shrink-0 h-[42px] border-b border-[#d4e7d9] ${
            compact ? 'justify-center px-2' : 'justify-between px-4'
          }`}
        >
          {!compact && (
            <span className="text-[10.5px] font-semibold tracking-wider uppercase text-[#588065]">
              Navigation
            </span>
          )}
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
            title={compact ? 'Expand sidebar' : 'Collapse sidebar'}
            className="p-1.5 rounded-lg text-[#3d6a4b] hover:text-[#0f3a20] hover:bg-[#d3ead8] transition-colors shrink-0 cursor-pointer"
          >
            {compact ? (
              <PanelLeftOpen className="w-4 h-4" />
            ) : (
              <PanelLeftClose className="w-4 h-4" />
            )}
          </button>
        </div>
      )}

      {/* Scrollable Grouped Navigation */}
      <nav
        aria-label="Primary navigation"
        className={`flex-1 overflow-y-auto py-3 ${
          compact ? 'px-2.5 space-y-3' : 'px-3 space-y-3.5'
        }`}
      >
        {NAVIGATION_GROUPS.map((group, groupIdx) => (
          <div key={group.id}>
            {!compact ? (
              <p className="px-3 mb-1 text-[10.5px] font-semibold tracking-wider text-[#588065] uppercase">
                {group.label}
              </p>
            ) : (
              groupIdx > 0 && (
                <div className="mx-2 mb-2 border-t border-[#d4e7d9]" />
              )
            )}

            <div className="space-y-0.5">
              {group.items.map((item) => {
                const Icon = item.icon;
                const isActive = activeRoute === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelectRoute(item.id);
                      hideTooltip();
                      if (isMobile) onCloseMobile();
                    }}
                    onMouseEnter={(e) => showTooltip(e, item.label)}
                    onMouseLeave={hideTooltip}
                    onFocus={(e) => showTooltip(e, item.label)}
                    onBlur={hideTooltip}
                    aria-label={compact ? item.label : undefined}
                    aria-current={isActive ? 'page' : undefined}
                    className={`group relative w-full flex items-center rounded-xl text-[13px] font-medium transition-colors duration-150 whitespace-nowrap cursor-pointer ${
                      compact
                        ? 'justify-center h-9 w-full'
                        : 'gap-2.5 px-3 py-1.5'
                    } ${
                      isActive
                        ? 'text-[#0f3a20] font-semibold'
                        : 'text-[#3d6a4b] hover:text-[#0f3a20] hover:bg-[#e1f1e5]'
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId={isMobile ? 'mobileActiveNav' : 'desktopActiveNav'}
                        transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
                        className="absolute inset-0 rounded-xl bg-[#d3ead8] border border-[#b4d4bd]"
                        aria-hidden="true"
                      />
                    )}
                    <Icon
                      className={`relative z-10 w-[17px] h-[17px] shrink-0 transition-colors ${
                        isActive
                          ? 'text-[#1f6b3a]'
                          : 'text-[#588065] group-hover:text-[#1f6b3a]'
                      }`}
                    />
                    {!compact && (
                      <span className="relative z-10 truncate">{item.label}</span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      {/* Bottom Footer Actions */}
      <div
        className={`shrink-0 border-t border-[#d4e7d9] py-2 space-y-1 ${
          compact ? 'px-2.5' : 'px-3'
        }`}
      >

        {onOpenIntro && (
          <button
            type="button"
            onClick={() => {
              onOpenIntro();
              if (isMobile) onCloseMobile();
            }}
            onMouseEnter={(e) => showTooltip(e, 'Opening Showcase')}
            onMouseLeave={hideTooltip}
            onFocus={(e) => showTooltip(e, 'Opening Showcase')}
            onBlur={hideTooltip}
            aria-label={compact ? 'Opening Showcase' : undefined}
            className={`w-full flex items-center rounded-xl text-xs font-medium text-[#1f6b3a] hover:text-[#0f3a20] hover:bg-[#d3ead8]/80 transition-colors cursor-pointer ${
              compact ? 'justify-center h-8' : 'gap-2.5 px-3 py-1.5'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
            {!compact && <span>Opening Showcase</span>}
          </button>
        )}

        <button
          type="button"
          onClick={onResetDemo}
          onMouseEnter={(e) => showTooltip(e, 'Reset Demo Data')}
          onMouseLeave={hideTooltip}
          onFocus={(e) => showTooltip(e, 'Reset Demo Data')}
          onBlur={hideTooltip}
          aria-label={compact ? 'Reset Demo Data' : undefined}
          className={`w-full flex items-center rounded-xl text-xs font-medium text-[#3d6a4b] hover:text-[#0f3a20] hover:bg-[#d3ead8]/70 transition-colors cursor-pointer ${
            compact ? 'justify-center h-8' : 'gap-2.5 px-3 py-1.5'
          }`}
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0" />
          {!compact && <span>Reset Demo Data</span>}
        </button>

        <button
          type="button"
          onClick={() => {
            onSelectRoute('profile');
            if (isMobile) onCloseMobile();
          }}
          onMouseEnter={(e) => showTooltip(e, USER_PROFILE.name)}
          onMouseLeave={hideTooltip}
          className={`w-full flex items-center rounded-xl hover:bg-[#e1f1e5] transition-colors cursor-pointer text-left ${
            compact ? 'justify-center p-1' : 'gap-2.5 px-2.5 py-1.5'
          }`}
        >
          <div className="h-8 w-8 rounded-full overflow-hidden bg-[#d3ead8] shrink-0 ring-1 ring-[#b4d4bd]">
            <img
              src={USER_PROFILE.avatarUrl}
              alt={USER_PROFILE.name}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
              onError={(e) => {
                (e.currentTarget as HTMLImageElement).style.display = 'none';
              }}
            />
          </div>
          {!compact && (
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#0f3a20] truncate">
                {USER_PROFILE.name}
              </p>
              <p className="text-[11px] text-[#588065] truncate">
                {USER_PROFILE.city} · INR
              </p>
            </div>
          )}
        </button>
      </div>

      {/* Fixed-position collapsed tooltip */}
      <AnimatePresence>
        {compact && tooltip && (
          <motion.div
            role="tooltip"
            initial={{ opacity: 0, x: -4 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -4 }}
            transition={{ duration: 0.12 }}
            style={{ top: tooltip.top, left: tooltip.left }}
            className="fixed z-50 -translate-y-1/2 pointer-events-none px-2.5 py-1.5 rounded-lg bg-[#0f3a20] text-xs font-medium text-[#eaf4ec] shadow-xl shadow-[#0f3a20]/25 whitespace-nowrap"
          >
            {tooltip.label}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function Sidebar(props: SidebarProps) {
  return (
    <>
      <motion.aside
        initial={false}
        animate={{ width: props.collapsed ? 74 : 256 }}
        transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
        className="hidden lg:block shrink-0 sticky top-[68px] h-[calc(100vh-68px)] z-30"
      >
        <SidebarInner {...props} />
      </motion.aside>

      {typeof document !== 'undefined' &&
        createPortal(
          <AnimatePresence>
            {props.mobileOpen && (
              <div className="fixed inset-0 z-[100]">
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.16 }}
                  onClick={props.onCloseMobile}
                  className="absolute inset-0 bg-[#0f3a20]/35 backdrop-blur-xs"
                />
                <motion.aside
                  initial={{ x: -280 }}
                  animate={{ x: 0 }}
                  exit={{ x: -280 }}
                  transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
                  className="relative z-10 h-full w-[272px] shadow-2xl shadow-[#0f3a20]/25"
                >
                  <SidebarInner {...props} collapsed={false} isMobile />
                </motion.aside>
              </div>
            )}
          </AnimatePresence>,
          document.body
        )}
    </>
  );
}
