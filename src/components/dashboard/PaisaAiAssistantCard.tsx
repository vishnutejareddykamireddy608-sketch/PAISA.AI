import React, { useState } from 'react';
import { ArrowUpRight, Mic, PhoneCall } from 'lucide-react';
import { motion } from 'framer-motion';

export const SUGGESTED_VOICE_QUESTIONS = [
  'How much did I save this month?',
  'Where did most of my money go?',
  'Show my monthly expenses.',
  'How can I save more?',
] as const;

const WAVEFORM_BARS = [
  { scaleMin: 0.22, scaleMax: 0.56, duration: 1.9, delay: 0.0 },
  { scaleMin: 0.32, scaleMax: 0.78, duration: 1.6, delay: 0.12 },
  { scaleMin: 0.2, scaleMax: 0.64, duration: 2.0, delay: 0.24 },
  { scaleMin: 0.4, scaleMax: 0.96, duration: 1.5, delay: 0.08 },
  { scaleMin: 0.26, scaleMax: 0.72, duration: 1.8, delay: 0.3 },
  { scaleMin: 0.46, scaleMax: 1.0, duration: 1.45, delay: 0.18 },
  { scaleMin: 0.3, scaleMax: 0.84, duration: 1.75, delay: 0.06 },
  { scaleMin: 0.24, scaleMax: 0.66, duration: 1.95, delay: 0.26 },
  { scaleMin: 0.38, scaleMax: 0.92, duration: 1.55, delay: 0.14 },
  { scaleMin: 0.28, scaleMax: 0.74, duration: 1.85, delay: 0.34 },
  { scaleMin: 0.36, scaleMax: 0.88, duration: 1.6, delay: 0.2 },
  { scaleMin: 0.22, scaleMax: 0.6, duration: 2.05, delay: 0.1 },
  { scaleMin: 0.34, scaleMax: 0.8, duration: 1.7, delay: 0.28 },
  { scaleMin: 0.26, scaleMax: 0.68, duration: 1.9, delay: 0.16 },
  { scaleMin: 0.42, scaleMax: 0.94, duration: 1.5, delay: 0.04 },
  { scaleMin: 0.22, scaleMax: 0.58, duration: 1.95, delay: 0.22 },
  { scaleMin: 0.32, scaleMax: 0.76, duration: 1.65, delay: 0.32 },
  { scaleMin: 0.2, scaleMax: 0.5, duration: 2.1, delay: 0.12 },
];

interface PaisaAiAssistantCardProps {
  onOpenVoiceModal: (initialQuestion?: string) => void;
}

export function PaisaAiAssistantCard({ onOpenVoiceModal }: PaisaAiAssistantCardProps) {
  const [ctaHovered, setCtaHovered] = useState(false);

  return (
    <section
      aria-label="PAISA AI Assistant"
      className="relative overflow-hidden rounded-[22px] bg-[#0f3a20] text-[#eaf4ec] border border-[#1f6b3a]/40 shadow-[0_14px_38px_rgba(15,58,32,0.16)]"
    >
      {/* Subtle ambient forest lighting — compositor-safe gradients */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 w-80 h-80 rounded-full bg-[radial-gradient(circle,rgba(47,138,76,0.38)_0%,rgba(15,58,32,0)_70%)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 -left-20 w-72 h-72 rounded-full bg-[radial-gradient(circle,rgba(211,234,216,0.12)_0%,rgba(15,58,32,0)_72%)]"
      />

      <div className="relative z-10 p-6 sm:p-8 lg:p-9">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-7 lg:gap-10">
          {/* Left: Editorial headline, description & subtle voice waveform */}
          <div className="min-w-0 max-w-2xl space-y-3.5">
            <p className="text-xs font-medium tracking-[0.01em] text-[#b9dec3]">
              PAISA AI Assistant · Telugu · Hindi · English
            </p>

            <h2 className="font-display text-[28px] sm:text-[34px] lg:text-[38px] font-semibold leading-[1.12] tracking-tight text-white [text-wrap:balance]">
              Talk to Your Money
            </h2>

            <p className="text-[15px] sm:text-base leading-relaxed text-[#d3ead8] max-w-xl">
              Ask anything about your finances in Telugu, Hindi or English.
            </p>

            {/* Subtle animated voice waveform (compositor scaleY only) */}
            <div
              aria-hidden="true"
              className="pt-2 flex items-center gap-1.5 h-11"
            >
              {WAVEFORM_BARS.map((bar, idx) => (
                <motion.span
                  key={idx}
                  className="w-[3px] h-9 rounded-full bg-[#a8dbB5]/85 origin-center will-change-transform"
                  animate={{
                    scaleY: ctaHovered
                      ? [bar.scaleMin * 1.15, Math.min(1, bar.scaleMax * 1.15), bar.scaleMin * 1.15]
                      : [Math.max(0.28, bar.scaleMin * 1.25), Math.min(0.95, bar.scaleMax * 0.92), Math.max(0.28, bar.scaleMin * 1.25)],
                    opacity: ctaHovered ? [0.7, 1, 0.7] : [0.48, 0.88, 0.48],
                  }}
                  transition={{
                    duration: ctaHovered ? bar.duration * 0.58 : bar.duration,
                    repeat: Infinity,
                    ease: 'easeInOut',
                    delay: bar.delay,
                  }}
                />
              ))}
              <span className="ml-3 text-xs text-[#c7e6cf] whitespace-nowrap">
                Voice &amp; AI assistant ready
              </span>
            </div>
          </div>

          {/* Right: Prominent animated Voice Call / Microphone trigger */}
          <div className="flex flex-row lg:flex-col items-center gap-4 shrink-0">
            <div className="relative flex items-center justify-center">
              {/* Gentle ambient ripple rings */}
              <motion.span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full border border-[#d3ead8]/45 will-change-transform"
                animate={{
                  scale: ctaHovered ? [1, 1.38] : [1, 1.24],
                  opacity: ctaHovered ? [0.55, 0] : [0.34, 0],
                }}
                transition={{
                  duration: ctaHovered ? 1.35 : 2.6,
                  repeat: Infinity,
                  ease: 'easeOut',
                }}
              />
              <motion.span
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 rounded-full border border-[#9cd1a9]/35 will-change-transform"
                animate={{
                  scale: ctaHovered ? [1, 1.54] : [1, 1.36],
                  opacity: ctaHovered ? [0.38, 0] : [0.22, 0],
                }}
                transition={{
                  duration: ctaHovered ? 1.35 : 2.6,
                  repeat: Infinity,
                  ease: 'easeOut',
                  delay: ctaHovered ? 0.45 : 0.9,
                }}
              />

              <motion.button
                type="button"
                onClick={() => onOpenVoiceModal()}
                onMouseEnter={() => setCtaHovered(true)}
                onMouseLeave={() => setCtaHovered(false)}
                onFocus={() => setCtaHovered(true)}
                onBlur={() => setCtaHovered(false)}
                whileTap={{ scale: 0.96 }}
                whileHover={{ scale: 1.03 }}
                aria-label="Start voice call with PAISA AI Assistant"
                className="relative z-10 w-[84px] h-[84px] sm:w-[96px] sm:h-[96px] rounded-full bg-[#d3ead8] hover:bg-white text-[#0f3a20] shadow-[0_10px_28px_rgba(0,0,0,0.28)] flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-[#d3ead8]"
              >
                <Mic className="w-9 h-9 sm:w-10 sm:h-10 stroke-[2.1]" />
              </motion.button>
            </div>

            <button
              type="button"
              onClick={() => onOpenVoiceModal()}
              onMouseEnter={() => setCtaHovered(true)}
              onMouseLeave={() => setCtaHovered(false)}
              className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2.5 rounded-xl bg-[#1f6b3a] hover:bg-[#2f8a4c] text-white text-sm font-semibold border border-[#3d8b58]/50 transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-[#d3ead8]"
            >
              <PhoneCall className="w-4 h-4 shrink-0" />
              <span>Start Voice Call</span>
            </button>
          </div>
        </div>

        {/* Suggested questions strip */}
        <div className="mt-7 pt-5 border-t border-white/15">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <span className="text-xs font-medium text-[#b9dec3] whitespace-nowrap shrink-0">
              Try asking:
            </span>
            <div className="flex flex-wrap gap-2">
              {SUGGESTED_VOICE_QUESTIONS.map((question) => (
                <button
                  key={question}
                  type="button"
                  onClick={() => onOpenVoiceModal(question)}
                  className="group inline-flex items-center gap-1.5 min-h-[38px] px-3.5 py-1.5 rounded-xl bg-white/[0.08] hover:bg-white/[0.16] border border-white/15 hover:border-[#d3ead8]/45 text-left text-[13px] font-medium text-[#eaf4ec] transition-colors cursor-pointer focus-visible:outline-[#d3ead8]"
                >
                  <span>{question}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0 text-[#b9dec3] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
