import React, { useState } from 'react';
import { MessageSquareText, Mic } from 'lucide-react';
import type {
  CategoryBreakdownItem,
  CoachMessage,
  FinancialSummary,
  NavRoute,
  SavingsGoal,
  Transaction,
} from '../../types/finance';
import { CoachView } from './CoachView';
import { VoiceAssistantView } from './VoiceAssistantView';

interface AiAssistantHubProps {
  messages: CoachMessage[];
  onAppendMessages: (msgs: CoachMessage[]) => void;
  onClearMessages: () => void;
  transactions: Transaction[];
  goals: SavingsGoal[];
  summary: FinancialSummary;
  categoryBreakdown: CategoryBreakdownItem[];
  monthKey: string;
  onNavigate: (route: NavRoute) => void;
}

export function AiAssistantHub(props: AiAssistantHubProps) {
  const [mode, setMode] = useState<'coach' | 'voice'>('coach');

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[#1f6b3a]">Intelligence</p>
          <h1 className="text-2xl sm:text-[26px] font-semibold text-[#0f3a20] tracking-tight mt-0.5">
            PAISA AI Assistant
          </h1>
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#e3f1e6] border border-[#c5dccb]"
          role="tablist"
          aria-label="Assistant mode"
        >
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'coach'}
            onClick={() => setMode('coach')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'coach'
                ? 'bg-[#d3ead8] text-[#123d22]'
                : 'text-[#3d6a4b] hover:text-[#1d4a2d]'
            }`}
          >
            <MessageSquareText className="w-3.5 h-3.5" />
            <span>Savings Coach</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'voice'}
            onClick={() => setMode('voice')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
              mode === 'voice'
                ? 'bg-[#d3ead8] text-[#123d22]'
                : 'text-[#3d6a4b] hover:text-[#1d4a2d]'
            }`}
          >
            <Mic className="w-3.5 h-3.5" />
            <span>Voice Assistant</span>
          </button>
        </div>
      </div>

      {mode === 'coach' ? (
        <CoachView
          messages={props.messages}
          onAppendMessages={props.onAppendMessages}
          onClearMessages={props.onClearMessages}
          transactions={props.transactions}
          goals={props.goals}
          summary={props.summary}
          monthKey={props.monthKey}
          onNavigate={props.onNavigate}
        />
      ) : (
        <VoiceAssistantView
          summary={props.summary}
          categoryBreakdown={props.categoryBreakdown}
        />
      )}
    </div>
  );
}
