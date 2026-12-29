import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Calendar,
  ChevronDown,
  Globe,
  LogOut,
  Menu,
  Plus,
  Search,
  Settings,
  UserCircle2,
  X,
  CheckCheck,
  RotateCcw,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import type { NavRoute, Transaction, VoiceLanguage } from '../../types/finance';
import { ALL_NAV_ITEMS } from '../../config/navigation';
import { USER_PROFILE } from '../../data/seedData';
import { formatINR } from '../../utils/finance';
import { BrandMark } from './Sidebar';

export interface NotificationItem {
  id: string;
  title: string;
  description: string;
  time: string;
  unread: boolean;
  route: NavRoute;
}

const LANGUAGE_OPTIONS: Array<{ code: VoiceLanguage; short: string; label: string }> = [
  { code: 'en-IN', short: 'EN', label: 'English' },
  { code: 'hi-IN', short: 'HI', label: 'हिन्दी (Hindi)' },
  { code: 'te-IN', short: 'TE', label: 'తెలుగు (Telugu)' },
];

interface TopHeaderProps {
  activeRoute: NavRoute;
  transactions: Transaction[];
  language: VoiceLanguage;
  onChangeLanguage: (lang: VoiceLanguage) => void;
  onSelectRoute: (route: NavRoute) => void;
  onOpenMobileMenu: () => void;
  onQuickAddExpense: () => void;
  onResetDemo: () => void;
  notifications: NotificationItem[];
  onMarkAllRead: () => void;
  onOpenIntro?: () => void;
}

export function TopHeader({
  transactions,
  language,
  onChangeLanguage,
  onSelectRoute,
  onOpenMobileMenu,
  onQuickAddExpense,
  onResetDemo,
  notifications,
  onMarkAllRead,
  onOpenIntro,
}: TopHeaderProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [openMenu, setOpenMenu] = useState<'none' | 'notifications' | 'language' | 'profile'>('none');

  const headerRef = useRef<HTMLElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const brandSlotRef = useRef<HTMLButtonElement>(null);
  const floatingBrandRef = useRef<HTMLButtonElement>(null);
  const heroAtmosphereRef = useRef<HTMLDivElement>(null);
  const heroEyebrowRef = useRef<HTMLDivElement>(null);
  const heroTaglineRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const searchChromeRef = useRef<HTMLDivElement>(null);
  const rightChromeRef = useRef<HTMLDivElement>(null);
  const mobileMenuChromeRef = useRef<HTMLButtonElement>(null);

  const unreadCount = notifications.filter((n) => n.unread).length;
  const activeLang = LANGUAGE_OPTIONS.find((l) => l.code === language) ?? LANGUAGE_OPTIONS[0];

  const formattedDate = useMemo(() => {
    return new Intl.DateTimeFormat('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
    }).format(new Date('2026-12-25T12:00:00'));
  }, []);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(e.target as Node)) {
        setOpenMenu('none');
        setSearchFocused(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpenMenu('none');
        setSearchFocused(false);
        setMobileSearchOpen(false);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchInputRef.current?.focus();
        setSearchFocused(true);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, []);

  useEffect(() => {
    let raf = 0;
    let alive = true;
    const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
    const smoothstep = (e0: number, e1: number, x: number) => {
      const t = clamp((x - e0) / (e1 - e0), 0, 1);
      return t * t * (3 - 2 * t);
    };
    const easeInOutCubic = (t: number) =>
      t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    const update = () => {
      if (!alive) return;
      const slot = brandSlotRef.current;
      const brand = floatingBrandRef.current;
      const header = headerRef.current;
      if (!slot || !brand || !header) return;

      const vh = window.innerHeight || 900;
      const vw = window.innerWidth || 1440;
      const scrollY = window.scrollY;

      // Subtle hairline progress across the hero-to-dashboard journey
      const totalHero = vh * 1.95;
      if (progressBarRef.current) {
        const gp = clamp(scrollY / totalHero, 0, 1);
        progressBarRef.current.style.transform = `scaleX(${gp.toFixed(4)})`;
        progressBarRef.current.style.opacity = gp > 0.01 && gp < 0.995 ? '1' : '0';
      }

      // Transparent over the animated WebGL hero; softly frosted once inside the dashboard
      const dashBlend = smoothstep(vh * 1.65, vh * 1.95, scrollY);
      if (dashBlend > 0.01) {
        header.style.backgroundColor = `rgba(234, 244, 236, ${(0.88 * dashBlend).toFixed(3)})`;
        header.style.backdropFilter = `blur(${(12 * dashBlend).toFixed(1)}px)`;
        header.style.borderBottomColor = `rgba(200, 223, 208, ${(0.95 * dashBlend).toFixed(3)})`;
      } else {
        header.style.backgroundColor = 'transparent';
        header.style.backdropFilter = 'none';
        header.style.borderBottomColor = 'transparent';
      }

      const raw = clamp(scrollY / (vh * 0.92), 0, 1);
      const p = easeInOutCubic(raw);

      const baseFontPx = parseFloat(getComputedStyle(brand).fontSize) || 152;
      const baseW = brand.offsetWidth || 420;
      const baseH = brand.offsetHeight || 152;

      const endFontPx = 22;
      const endScale = clamp(endFontPx / baseFontPx, 0.08, 1);

      const startX = (vw - baseW) / 2;
      const startY = vh * 0.46 - baseH / 2;

      const slotRect = slot.getBoundingClientRect();
      const endW = baseW * endScale;
      const endX = slotRect.left + (slotRect.width - endW) / 2;
      const endY = slotRect.top + (slotRect.height - baseH * endScale) / 2;

      // Keep the flying wordmark sweeping cleanly up the left side, clear of the Search bar
      const cpX = Math.max(endX, startX * 0.12);
      const cpY = Math.max(endY + 12, startY * 0.58);
      const inv = 1 - p;
      const x = inv * inv * startX + 2 * inv * p * cpX + p * p * endX;
      const y = inv * inv * startY + 2 * inv * p * cpY + p * p * endY;

      const s = 1 + (endScale - 1) * p;
      const tilt = Math.sin(p * Math.PI) * (vw > 640 ? -1.4 : -0.6);

      brand.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${s.toFixed(4)}) rotate(${tilt.toFixed(2)}deg)`;

      // Sharp architectural depth while huge, flat razor-crisp ink when docked
      const depth = 1 - smoothstep(0.15, 0.92, p);
      brand.style.filter =
        depth > 0.03
          ? `drop-shadow(0 ${(10 * depth).toFixed(1)}px ${(22 * depth).toFixed(1)}px rgba(10,40,21,${(0.32 * depth).toFixed(2)})) drop-shadow(0 ${(2 * depth).toFixed(1)}px 0 rgba(234,244,236,${(0.92 * depth).toFixed(2)}))`
          : 'none';

      // Airy radial mint spotlight behind the monumental hero lockup (no card or box!)
      if (heroAtmosphereRef.current) {
        const atmo = 1 - smoothstep(0.0, 0.55, raw);
        heroAtmosphereRef.current.style.opacity = atmo.toFixed(3);
      }

      // Eyebrow & tagline gracefully drift apart and dissolve on initial scroll
      const metaFade = 1 - smoothstep(0.0, 0.32, raw);
      const metaShift = (1 - metaFade) * 26;
      if (heroEyebrowRef.current) {
        heroEyebrowRef.current.style.opacity = metaFade.toFixed(3);
        heroEyebrowRef.current.style.transform = `translate3d(-50%, ${(-metaShift).toFixed(1)}px, 0)`;
        heroEyebrowRef.current.style.top = `${(startY - (vw > 640 ? 42 : 30)).toFixed(1)}px`;
      }
      if (heroTaglineRef.current) {
        heroTaglineRef.current.style.opacity = metaFade.toFixed(3);
        heroTaglineRef.current.style.transform = `translate3d(-50%, ${metaShift.toFixed(1)}px, 0)`;
        heroTaglineRef.current.style.top = `${(startY + baseH + (vw > 640 ? 22 : 14)).toFixed(1)}px`;
      }

      // Header chrome stays cleanly visible and interactive at all times (including full-screen y=0)
      if (searchChromeRef.current) {
        searchChromeRef.current.style.opacity = '1';
        searchChromeRef.current.style.transform = 'none';
        searchChromeRef.current.style.pointerEvents = 'auto';
      }
      if (rightChromeRef.current) {
        rightChromeRef.current.style.opacity = '1';
        rightChromeRef.current.style.transform = 'none';
        rightChromeRef.current.style.pointerEvents = 'auto';
      }
      if (mobileMenuChromeRef.current) {
        mobileMenuChromeRef.current.style.opacity = '1';
        mobileMenuChromeRef.current.style.transform = 'none';
        mobileMenuChromeRef.current.style.pointerEvents = 'auto';
      }
    };

    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(update);
    };

    const ro =
      typeof ResizeObserver !== 'undefined' && headerRef.current
        ? new ResizeObserver(schedule)
        : null;
    if (ro && headerRef.current) ro.observe(headerRef.current);

    schedule();
    try {
      document.fonts?.load('120px Anton').then(schedule).catch(() => {});
    } catch {
      // ignore font load API errors
    }
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule, { passive: true });
    document.addEventListener('fullscreenchange', schedule);
    document.addEventListener('webkitfullscreenchange', schedule as EventListener);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      ro?.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      document.removeEventListener('fullscreenchange', schedule);
      document.removeEventListener('webkitfullscreenchange', schedule as EventListener);
    };
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { pages: ALL_NAV_ITEMS.slice(0, 5), txns: [] as Transaction[] };
    const pages = ALL_NAV_ITEMS.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.shortDescription.toLowerCase().includes(q)
    ).slice(0, 4);
    const txns = transactions
      .filter((tx) =>
        `${tx.merchant} ${tx.category} ${tx.note}`.toLowerCase().includes(q)
      )
      .slice(0, 4);
    return { pages, txns };
  }, [searchQuery, transactions]);

  const toggleMenu = (target: 'notifications' | 'language' | 'profile') => {
    setSearchFocused(false);
    setOpenMenu((prev) => (prev === target ? 'none' : target));
  };

  return (
    <>
      {/* Razor-thin scroll progress hairline across the top edge */}
      <div
        ref={progressBarRef}
        aria-hidden="true"
        className="pointer-events-none fixed top-0 inset-x-0 z-[60] h-[2px] origin-left bg-gradient-to-r from-[#0f3a20] via-[#1f6b3a] to-[#2f8a4c] opacity-0 transition-opacity duration-200 will-change-transform"
      />

      {/* Airy sunlit mint radial glow behind the monumental hero wordmark (no box/pill) */}
      <div
        ref={heroAtmosphereRef}
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-[35] will-change-opacity"
        style={{
          background:
            'radial-gradient(ellipse 56% 36% at 50% 45%, rgba(234,244,236,0.92) 0%, rgba(234,244,236,0.58) 48%, rgba(234,244,236,0) 80%)',
        }}
      />

      {/* Hero editorial eyebrow (dissolves upward on scroll) */}
      <div
        ref={heroEyebrowRef}
        aria-hidden="true"
        className="pointer-events-none fixed left-1/2 z-[45] flex items-center gap-2 sm:gap-3 whitespace-nowrap will-change-transform"
      >
        <span className="h-[1px] w-4 sm:w-10 bg-[#1f6b3a]/60" />
        <span className="text-[9.5px] sm:text-[11px] font-semibold tracking-[0.18em] sm:tracking-[0.28em] uppercase text-[#0b2d18]">
          Personal Finance Intelligence
        </span>
        <span className="h-[1px] w-4 sm:w-10 bg-[#1f6b3a]/60" />
      </div>

      {/* Hero tagline lockup (dissolves downward on scroll) */}
      <div
        ref={heroTaglineRef}
        aria-hidden="true"
        className="pointer-events-none fixed left-1/2 z-[45] flex flex-col items-center gap-2.5 whitespace-nowrap will-change-transform"
      >
        <span className="h-[1.5px] w-14 sm:w-20 bg-gradient-to-r from-transparent via-[#1f6b3a]/70 to-transparent" />
        <span className="text-[10.5px] sm:text-[12px] font-medium tracking-[0.26em] uppercase text-[#144726]">
          Spend Smarter · Save Better
        </span>
      </div>

        <header
          ref={headerRef}
          className="fixed top-0 inset-x-0 z-50 h-[68px] flex items-center justify-between gap-3 sm:gap-4 px-4 sm:px-6 lg:px-8 bg-transparent border-b border-transparent transition-[border-color] duration-150"
        >
        {/* Left Zone: Brand + Mobile Trigger + Global Search */}
        <div className="flex items-center gap-2.5 sm:gap-4 flex-1 min-w-0">
          <button
            ref={mobileMenuChromeRef}
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation menu"
            title="Open navigation menu"
            className="p-2 -ml-1 rounded-xl bg-white/82 backdrop-blur-md border border-[#0f3a20]/12 text-[#0f3a20] hover:bg-[#d3ead8] hover:border-[#1f6b3a]/30 shrink-0 shadow-xs transition-colors cursor-pointer"
          >
            <Menu className="w-5 h-5" />
          </button>

          <button
            ref={brandSlotRef}
            type="button"
            onClick={onOpenIntro}
            aria-label="PAISA.AI"
            title="Back to top showcase"
            className="shrink-0 w-[68px] sm:w-[74px] h-[28px] bg-transparent border-0 p-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#1f6b3a]"
          />

          {/* Scroll-linked wordmark: sculpted gradient Anton ink, zero box/icon, bezier docks to header */}
          <button
            ref={floatingBrandRef}
            type="button"
            onClick={onOpenIntro}
            title="Back to top showcase"
            className="fixed left-0 top-0 z-20 origin-top-left bg-transparent border-0 p-0 font-['Anton',Impact,sans-serif] text-[clamp(70px,12.2vw,178px)] font-normal leading-[0.88] tracking-[0.02em] uppercase whitespace-nowrap cursor-pointer select-none will-change-transform focus-visible:outline-2 focus-visible:outline-[#1f6b3a]"
          >
            <span className="bg-gradient-to-b from-[#072111] via-[#103d21] to-[#1d6235] bg-clip-text text-transparent">
              PAISA
            </span>
            <span className="bg-gradient-to-b from-[#2f8a4c] to-[#16592d] bg-clip-text text-transparent">
              .AI
            </span>
          </button>

          {/* Desktop Global Search Field */}
          <div
            ref={searchChromeRef}
            className="relative hidden md:block flex-1 min-w-0"
          >
            <Search className="w-4 h-4 text-[#3d6a4b] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              ref={searchInputRef}
            type="search"
            aria-label="Global search"
            value={searchQuery}
            onFocus={() => {
              setOpenMenu('none');
              setSearchFocused(true);
            }}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search pages, merchants, categories..."
            className="w-full pl-10 pr-14 py-2 rounded-xl bg-white/82 backdrop-blur-md border border-[#0f3a20]/12 hover:border-[#1f6b3a]/35 focus:border-[#1f6b3a] text-sm text-[#0f3a20] placeholder:text-[#3d6a4b] shadow-xs focus:outline-none transition-colors"
          />
          <kbd className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 hidden xl:inline-flex items-center px-1.5 py-0.5 rounded bg-[#eaf4ec]/90 border border-[#0f3a20]/12 text-[10px] font-mono text-[#3d6a4b]">
            Ctrl K
          </kbd>

          <AnimatePresence>
            {searchFocused && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.14 }}
                className="absolute left-0 right-0 mt-2 rounded-2xl bg-white border border-[#bfd7c6] shadow-2xl shadow-[#0f3a20]/15 overflow-hidden z-50"
              >
                <div className="p-2 max-h-80 overflow-y-auto space-y-2">
                  {searchResults.pages.length > 0 && (
                    <div>
                      <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#588065]">
                        {searchQuery.trim() ? 'Pages' : 'Quick Jump'}
                      </p>
                      {searchResults.pages.map((page) => {
                        const Icon = page.icon;
                        return (
                          <button
                            key={page.id}
                            type="button"
                            onClick={() => {
                              onSelectRoute(page.id);
                              setSearchFocused(false);
                              setSearchQuery('');
                            }}
                            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-[#eaf4ec] text-left transition-colors cursor-pointer"
                          >
                            <Icon className="w-4 h-4 text-[#1f6b3a] shrink-0" />
                            <div className="min-w-0">
                              <p className="text-xs font-semibold text-[#0f3a20] truncate">
                                {page.label}
                              </p>
                              <p className="text-[11px] text-[#3d6a4b] truncate">
                                {page.shortDescription}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {searchResults.txns.length > 0 && (
                    <div className="pt-1 border-t border-[#e1efe5]">
                      <p className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-[#588065]">
                        Transactions
                      </p>
                      {searchResults.txns.map((tx) => (
                        <button
                          key={tx.id}
                          type="button"
                          onClick={() => {
                            onSelectRoute('transactions');
                            setSearchFocused(false);
                            setSearchQuery('');
                          }}
                          className="w-full flex items-center justify-between gap-3 px-2.5 py-2 rounded-xl hover:bg-[#eaf4ec] text-left transition-colors cursor-pointer"
                        >
                          <div className="min-w-0">
                            <p className="text-xs font-semibold text-[#0f3a20] truncate">
                              {tx.merchant}
                            </p>
                            <p className="text-[11px] text-[#588065] truncate">
                              {tx.category} · {tx.date}
                            </p>
                          </div>
                          <span
                            className={`font-mono text-xs font-medium tabular-nums shrink-0 ${
                              tx.type === 'income' ? 'text-[#1f6b3a]' : 'text-[#0f3a20]'
                            }`}
                          >
                            {tx.type === 'income' ? '+' : '-'}
                            {formatINR(tx.amount)}
                          </span>
                        </button>
                      ))}
                    </div>
                  )}

                  {searchResults.pages.length === 0 && searchResults.txns.length === 0 && (
                    <p className="px-3 py-6 text-center text-xs text-[#3d6a4b]">
                      No pages or transactions match “{searchQuery}”.
                    </p>
                  )}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Right Zone (reveals smoothly as wordmark docks) */}
      <div
        ref={rightChromeRef}
        className="flex items-center gap-1.5 sm:gap-2.5 shrink-0 will-change-transform"
      >
        <div className="hidden xl:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#eaf4ec]/72 backdrop-blur-md border border-[#0f3a20]/10 shadow-xs text-xs text-[#0f3a20] whitespace-nowrap tabular-nums">
          <Calendar className="w-3.5 h-3.5 text-[#1f6b3a] shrink-0" />
          <span>{formattedDate}</span>
        </div>

        <button
          type="button"
          onClick={() => setMobileSearchOpen(true)}
          aria-label="Open search"
          className="md:hidden p-2 rounded-xl bg-[#eaf4ec]/75 backdrop-blur-md border border-[#0f3a20]/10 shadow-xs text-[#0f3a20] hover:bg-[#d3ead8] transition-colors"
        >
          <Search className="w-4 h-4" />
        </button>

        {/* Language Selector */}
        <div className="relative hidden sm:block">
          <button
            type="button"
            onClick={() => toggleMenu('language')}
            aria-label="Select language"
            aria-expanded={openMenu === 'language'}
            className="inline-flex items-center gap-1.5 px-2.5 py-2 rounded-xl bg-white/82 backdrop-blur-md hover:bg-[#eaf4ec]/95 border border-[#0f3a20]/12 shadow-xs text-xs font-medium text-[#0f3a20] transition-colors whitespace-nowrap cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-[#3d6a4b] shrink-0" />
            <span>{activeLang.short}</span>
            <ChevronDown className="w-3 h-3 text-[#588065] shrink-0" />
          </button>

          <AnimatePresence>
            {openMenu === 'language' && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.14 }}
                className="absolute right-0 mt-2 w-44 rounded-2xl bg-white border border-[#bfd7c6] shadow-2xl shadow-[#0f3a20]/15 p-1.5 z-50"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => {
                      onChangeLanguage(opt.code);
                      setOpenMenu('none');
                    }}
                    className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium transition-colors cursor-pointer ${
                      opt.code === language
                        ? 'bg-[#d3ead8] text-[#0f3a20] font-semibold'
                        : 'text-[#3d6a4b] hover:bg-[#eaf4ec] hover:text-[#0f3a20]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span className="font-mono text-[10px] opacity-75">{opt.short}</span>
                  </button>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Notification Center */}
        <div className="relative">
          <button
            type="button"
            onClick={() => toggleMenu('notifications')}
            aria-label={`Notifications (${unreadCount} unread)`}
            aria-expanded={openMenu === 'notifications'}
            className="relative p-2 rounded-xl bg-white/82 backdrop-blur-md hover:bg-[#eaf4ec]/95 border border-[#0f3a20]/12 shadow-xs text-[#0f3a20] transition-colors cursor-pointer"
          >
            <Bell className="w-4 h-4" />
            {unreadCount > 0 && (
              <span
                aria-hidden="true"
                className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#1f6b3a] text-white text-[10px] font-bold flex items-center justify-center tabular-nums"
              >
                {unreadCount}
              </span>
            )}
          </button>

          <AnimatePresence>
            {openMenu === 'notifications' && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.14 }}
                className="absolute right-0 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl bg-white border border-[#bfd7c6] shadow-2xl shadow-[#0f3a20]/15 overflow-hidden z-50"
              >
                <div className="px-4 py-3 border-b border-[#e1efe5] flex items-center justify-between gap-2">
                  <div>
                    <p className="text-sm font-semibold text-[#0f3a20]">Notifications</p>
                    <p className="text-[11px] text-[#588065]">
                      {unreadCount} unread update{unreadCount === 1 ? '' : 's'}
                    </p>
                  </div>
                  {unreadCount > 0 && (
                    <button
                      type="button"
                      onClick={onMarkAllRead}
                      className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1f6b3a] hover:text-[#123d22] cursor-pointer"
                    >
                      <CheckCheck className="w-3.5 h-3.5" />
                      <span>Mark all read</span>
                    </button>
                  )}
                </div>

                <div className="divide-y divide-[#e1efe5] max-h-72 overflow-y-auto">
                  {notifications.map((note) => (
                    <button
                      key={note.id}
                      type="button"
                      onClick={() => {
                        onSelectRoute(note.route);
                        setOpenMenu('none');
                      }}
                      className={`w-full text-left px-4 py-3 hover:bg-[#eaf4ec] transition-colors cursor-pointer ${
                        note.unread ? 'bg-[#f1f8f3]' : ''
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-xs font-semibold text-[#0f3a20]">
                          {note.title}
                        </p>
                        <span className="text-[10px] text-[#588065] shrink-0">
                          {note.time}
                        </span>
                      </div>
                      <p className="mt-1 text-[11px] text-[#3d6a4b] leading-relaxed">
                        {note.description}
                      </p>
                    </button>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* User Profile Dropdown */}
        <div className="relative hidden sm:block">
          <button
            type="button"
            onClick={() => toggleMenu('profile')}
            aria-label="Open profile menu"
            aria-expanded={openMenu === 'profile'}
            className="flex items-center gap-2 pl-1.5 pr-2.5 py-1 rounded-xl bg-white/82 backdrop-blur-md hover:bg-[#eaf4ec]/95 border border-[#0f3a20]/12 shadow-xs transition-colors cursor-pointer"
          >
            <div className="h-7 w-7 rounded-full overflow-hidden bg-[#d3ead8] shrink-0">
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
            <ChevronDown className="w-3.5 h-3.5 text-[#3d6a4b] shrink-0" />
          </button>

          <AnimatePresence>
            {openMenu === 'profile' && (
              <motion.div
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 4 }}
                transition={{ duration: 0.14 }}
                className="absolute right-0 mt-2 w-56 rounded-2xl bg-white border border-[#bfd7c6] shadow-2xl shadow-[#0f3a20]/15 overflow-hidden z-50"
              >
                <div className="px-4 py-3 border-b border-[#e1efe5]">
                  <p className="text-sm font-semibold text-[#0f3a20] truncate">
                    {USER_PROFILE.name}
                  </p>
                  <p className="text-[11px] text-[#3d6a4b] truncate mt-0.5">
                    {USER_PROFILE.role} · {USER_PROFILE.city}
                  </p>
                </div>

                <div className="p-1.5 space-y-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      onSelectRoute('profile');
                      setOpenMenu('none');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#285738] hover:text-[#0f3a20] hover:bg-[#eaf4ec] cursor-pointer"
                  >
                    <UserCircle2 className="w-4 h-4 text-[#588065]" />
                    <span>Profile</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onSelectRoute('settings');
                      setOpenMenu('none');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#285738] hover:text-[#0f3a20] hover:bg-[#eaf4ec] cursor-pointer"
                  >
                    <Settings className="w-4 h-4 text-[#588065]" />
                    <span>Settings</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onResetDemo();
                      setOpenMenu('none');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#285738] hover:text-[#0f3a20] hover:bg-[#eaf4ec] cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4 text-[#588065]" />
                    <span>Reset Demo Data</span>
                  </button>
                  <div className="my-1 border-t border-[#e1efe5]" />
                  <button
                    type="button"
                    onClick={() => {
                      onSelectRoute('dashboard');
                      setOpenMenu('none');
                    }}
                    className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium text-[#588065] hover:text-[#0f3a20] hover:bg-[#eaf4ec] cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>Local Workspace Mode</span>
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Primary Action: Add Transaction */}
        <button
          type="button"
          onClick={onQuickAddExpense}
          className="inline-flex items-center gap-1.5 px-3 sm:px-4 py-2 rounded-xl bg-[#1f6b3a] hover:bg-[#123d22] text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer shadow-sm shadow-[#0f3a20]/15"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span className="hidden sm:inline">Add Transaction</span>
          <span className="sm:hidden">Add</span>
        </button>
      </div>

      {/* Mobile Search Overlay */}
      <AnimatePresence>
        {mobileSearchOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[60] md:hidden bg-[#eaf4ec]/98 backdrop-blur-md p-4 flex flex-col gap-3"
          >
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#588065] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  autoFocus
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search pages or transactions..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-[#bfd7c6] text-sm text-[#0f3a20] focus:border-[#1f6b3a] focus:outline-none"
                />
              </div>
              <button
                type="button"
                onClick={() => setMobileSearchOpen(false)}
                aria-label="Close search"
                className="p-2.5 rounded-xl bg-[#d3ead8] text-[#0f3a20]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto space-y-1">
              {searchResults.pages.map((page) => {
                const Icon = page.icon;
                return (
                  <button
                    key={page.id}
                    type="button"
                    onClick={() => {
                      onSelectRoute(page.id);
                      setMobileSearchOpen(false);
                      setSearchQuery('');
                    }}
                    className="w-full flex items-center gap-3 px-3 py-3 rounded-xl hover:bg-[#d3ead8]/70 text-left"
                  >
                    <Icon className="w-4 h-4 text-[#1f6b3a] shrink-0" />
                    <span className="text-sm font-medium text-[#0f3a20]">
                      {page.label}
                    </span>
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
        </AnimatePresence>
      </header>
    </>
  );
}
