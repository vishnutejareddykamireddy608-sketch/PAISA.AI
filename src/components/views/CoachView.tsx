import React, { useEffect, useRef, useState } from 'react';
import { Send, Trash2, ShieldCheck, Lightbulb } from 'lucide-react';
import type {
  CoachMessage,
  FinancialSummary,
  NavRoute,
  SavingsGoal,
  Transaction,
} from '../../types/finance';
import {
  COACH_QUICK_PROMPTS,
  buildSimulatedCoachReply,
} from '../../services/coachService';
import { formatINR } from '../../utils/finance';

interface CoachViewProps {
  messages: CoachMessage[];
  onAppendMessages: (msgs: CoachMessage[]) => void;
  onClearMessages: () => void;
  transactions: Transaction[];
  goals: SavingsGoal[];
  summary: FinancialSummary;
  monthKey: string;
  onNavigate: (route: NavRoute) => void;
}

export function CoachView({
  messages,
  onAppendMessages,
  onClearMessages,
  transactions,
  goals,
  summary,
  monthKey,
  onNavigate,
}: CoachViewProps) {
  const [input, setInput] = useState('');
  const [thinking, setThinking] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  const didMountRef = useRef(false);

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [messages.length, thinking]);

  const sendPrompt = (text: string) => {
    const trimmed = text.trim();
    if (!trimmed || thinking) return;

    const userMsg: CoachMessage = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmed,
      timestamp: new Date().toISOString(),
    };

    onAppendMessages([userMsg]);
    setInput('');
    setThinking(true);

    window.setTimeout(() => {
      const reply = buildSimulatedCoachReply(
        trimmed,
        transactions,
        goals,
        monthKey
      );
      onAppendMessages([reply]);
      setThinking(false);
    }, 520);
  };

  return (
    <div className="space-y-6">
      <div className="lg:hidden">
        <h1 className="text-2xl font-semibold text-[#0f3a20] tracking-tight">
          AI Savings Coach
        </h1>
        <p className="text-sm text-[#3d6a4b] mt-0.5">
          Simulated guidance paired with verified ledger math
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Conversation Panel */}
        <section className="xl:col-span-8 glass-panel rounded-2xl flex flex-col min-h-[540px] max-h-[calc(100vh-190px)]">
          <div className="px-5 py-4 border-b border-[#d4e7d9] flex items-center justify-between gap-3">
            <div>
              <h2 className="text-sm font-semibold text-[#0f3a20]">
                Coaching Session
              </h2>
              <p className="text-xs text-[#3d6a4b] mt-0.5">
                Simulated recommendations · Figures verified against your ledger
              </p>
            </div>
            <button
              type="button"
              onClick={onClearMessages}
              aria-label="Reset coaching chat"
              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-[#3d6a4b] hover:text-[#1d4a2d] hover:bg-[#d3ead8] transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Reset Chat</span>
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${
                  msg.role === 'user' ? 'justify-end' : 'justify-start'
                }`}
              >
                {msg.role === 'user' ? (
                  <div className="max-w-[85%] rounded-2xl rounded-br-sm bg-[#d3ead8] border border-[#1f6b3a]/25 px-4 py-3 text-sm text-[#0f3a20] leading-relaxed">
                    {msg.text}
                  </div>
                ) : (
                  <div className="w-full max-w-[92%] space-y-3 rounded-2xl rounded-bl-sm bg-[#f4faf5] border border-[#cfe3d4] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#1d4a2d]">
                        PAISA.AI Coach
                      </span>
                      <span className="text-[#0f3a20]0">
                        Simulated recommendation
                      </span>
                    </div>

                    <p className="text-sm text-[#1d4a2d] leading-relaxed">
                      {msg.text}
                    </p>

                    {msg.verifiedFacts && msg.verifiedFacts.length > 0 && (
                      <div className="rounded-xl bg-[#eaf4ec] border border-[#1f6b3a]/20 p-3.5">
                        <p className="flex items-center gap-1.5 text-[11px] font-medium text-[#1f6b3a] mb-2">
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Verified ledger calculations</span>
                        </p>
                        <dl className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                          {msg.verifiedFacts.map((fact) => (
                            <div key={fact.label}>
                              <dt className="text-[#3d6a4b]">{fact.label}</dt>
                              <dd className="mt-0.5 font-mono font-medium text-[#0f3a20] tabular-nums">
                                {fact.value}
                              </dd>
                            </div>
                          ))}
                        </dl>
                      </div>
                    )}

                    {msg.simulatedTips && msg.simulatedTips.length > 0 && (
                      <div className="space-y-1.5 pt-1">
                        <p className="flex items-center gap-1.5 text-[11px] font-medium text-amber-700">
                          <Lightbulb className="w-3.5 h-3.5" />
                          <span>Simulated saving ideas (non-binding)</span>
                        </p>
                        <ul className="space-y-1.5 text-xs text-[#2d5a3d] leading-relaxed list-disc pl-5">
                          {msg.simulatedTips.map((tip, i) => (
                            <li key={i}>{tip}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}

            {thinking && (
              <div className="flex justify-start">
                <div className="rounded-2xl bg-[#f4faf5] border border-[#c5dccb] px-4 py-3 text-xs text-[#3d6a4b]">
                  Analyzing your recorded transactions...
                </div>
              </div>
            )}
            <div ref={bottomRef} />
          </div>

          {/* Quick prompts + Input */}
          <div className="border-t border-[#d4e7d9] px-5 py-4 space-y-3">
            <div className="flex flex-wrap gap-2">
              {COACH_QUICK_PROMPTS.map((q) => (
                <button
                  key={q}
                  type="button"
                  onClick={() => sendPrompt(q)}
                  disabled={thinking}
                  className="px-3 py-1.5 rounded-lg bg-[#d3ead8] hover:bg-[#c1e0c8] disabled:opacity-50 text-xs text-[#2d5a3d] hover:text-[#0f3a20] transition-colors"
                >
                  {q}
                </button>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendPrompt(input);
              }}
              className="flex items-center gap-2.5"
            >
              <input
                type="text"
                aria-label="Ask AI Savings Coach"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about spending habits, dining cuts, or goal pace..."
                className="flex-1 min-w-0 px-4 py-2.5 rounded-xl bg-white border border-[#bfd7c6] text-sm text-[#0f3a20] placeholder:text-[#0f3a20]0 focus:border-[#1f6b3a] focus:outline-none"
              />
              <button
                type="submit"
                disabled={!input.trim() || thinking}
                aria-label="Send message"
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#1f6b3a] hover:bg-[#123d22] disabled:bg-[#d3ead8] disabled:text-[#0f3a20]0 text-white text-sm font-semibold transition-colors shrink-0 cursor-pointer"
              >
                <Send className="w-4 h-4" />
                <span className="hidden sm:inline">Send</span>
              </button>
            </form>
          </div>
        </section>

        {/* Verified Context Sidebar */}
        <aside className="xl:col-span-4 space-y-4">
          <div className="glass-panel rounded-2xl p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-[#0f3a20]">
                Verified Ledger Context
              </h2>
              <p className="text-xs text-[#3d6a4b] mt-0.5">
                Computed directly from your saved transactions
              </p>
            </div>
            <dl className="divide-y divide-[#dcebe0] text-sm">
              <div className="py-2.5 flex items-center justify-between gap-2">
                <dt className="text-[#3d6a4b]">Monthly Income</dt>
                <dd className="font-mono font-medium text-[#1f6b3a] tabular-nums">
                  {formatINR(summary.monthIncome)}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <dt className="text-[#3d6a4b]">Living Spend</dt>
                <dd className="font-mono font-medium text-[#0f3a20] tabular-nums">
                  {formatINR(summary.monthExpenses)}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <dt className="text-[#3d6a4b]">Monthly Surplus</dt>
                <dd className="font-mono font-medium text-[#0f3a20] tabular-nums">
                  {formatINR(summary.monthSavings)}
                </dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <dt className="text-[#3d6a4b]">Savings Rate</dt>
                <dd className="font-mono font-medium text-[#1f6b3a] tabular-nums">
                  {summary.savingsRate}%
                </dd>
              </div>
            </dl>
          </div>

          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <h2 className="text-sm font-semibold text-[#0f3a20]">
              How recommendations work
            </h2>
            <p className="text-xs text-[#3d6a4b] leading-relaxed">
              This prototype uses a deterministic local coaching engine. Every rupee
              metric inside the green verified block is exact math from your
              transactions; bulleted suggestions are simulated advice and not live
              regulated financial advisory.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('simulator')}
              className="w-full py-2.5 px-4 rounded-xl bg-[#d3ead8] hover:bg-[#c1e0c8] text-[#0f3a20] text-xs font-semibold transition-colors"
            >
              Test numbers in What-If Simulator
            </button>
          </div>
        </aside>
      </div>
    </div>
  );
}
