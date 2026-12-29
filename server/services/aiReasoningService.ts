import crypto from 'node:crypto';
import { serverEnv } from '../config/env.ts';
import { AppError } from '../middleware/errorHandler.ts';
import type {
  BackendFinancialSummary,
  ChatRequestBody,
  ChatResult,
  ChatTurn,
  SupportedVoiceLanguage,
  ToolExecutionSummary,
} from '../types/api.ts';
import {
  FINANCIAL_TOOL_DEFINITIONS,
  executeFinancialTool,
  type FinancialDataProvider,
} from './financialToolsService.ts';
import { sendSarvamRequest } from './sarvamClient.ts';

/**
 * AI Conversational Reasoning Service — Sarvam 105B Conversations
 * ---------------------------------------------------------------
 * Calls Sarvam's official Chat Completions V2 REST API:
 *   POST https://api.sarvam.ai/v2/chat/completions
 *   Header: api-subscription-key
 *   Model:  sarvam-105b-conversations
 *
 * Implements a bounded multi-turn function-calling loop over allowlisted
 * read-only PAISA.AI financial tools. Never executes arbitrary code or SQL,
 * never trusts model-supplied user IDs, and never invents financial figures.
 */

const MAX_TOOL_ITERATIONS = 3;
const MAX_TOTAL_TOOL_CALLS = 6;
const MAX_STORED_CONVERSATIONS = 200;
const MAX_STORED_TURNS = 20;
const CONVERSATION_TTL_MS = 30 * 60 * 1000; // 30 minutes in-memory session TTL

const TELUGU_SCRIPT_RE = /[\u0C00-\u0C7F]/;
const DEVANAGARI_SCRIPT_RE = /[\u0900-\u097F]/;

interface SarvamToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments?: string;
  };
}

type SarvamMessage =
  | { role: 'system' | 'user'; content: string }
  | { role: 'assistant'; content: string | null; tool_calls?: SarvamToolCall[] }
  | { role: 'tool'; tool_call_id: string; content: string };

interface SarvamChatResponse {
  id?: string;
  model?: string;
  choices?: Array<{
    index?: number;
    finish_reason?: string | null;
    message?: {
      role?: string;
      content?: string | null;
      tool_calls?: SarvamToolCall[];
    };
  }>;
}

interface StoredConversation {
  ownerScope: string;
  turns: ChatTurn[];
  updatedAt: number;
}

const conversationStore = new Map<string, StoredConversation>();

export interface ReasoningContext {
  userId?: string;
  financialSummary?: BackendFinancialSummary;
  dataProvider?: FinancialDataProvider;
}

/**
 * Detects language directly from Unicode script so Telugu/Hindi replies
 * stay in the user's language even if no explicit `language` param is sent.
 */
export function detectLanguageFromText(
  text: string,
  fallback?: SupportedVoiceLanguage
): SupportedVoiceLanguage {
  if (TELUGU_SCRIPT_RE.test(text)) return 'te-IN';
  if (DEVANAGARI_SCRIPT_RE.test(text)) return 'hi-IN';
  return fallback ?? 'en-IN';
}

function buildSystemInstruction(language: SupportedVoiceLanguage): string {
  const languageDirective =
    language === 'te-IN'
      ? 'Respond naturally and concisely in Telugu (తెలుగు) using Telugu script. Keep the tone warm and clear for spoken voice conversation.'
      : language === 'hi-IN'
      ? 'Respond naturally and concisely in Hindi (हिन्दी) using Devanagari script. Keep the tone warm and clear for spoken voice conversation.'
      : 'Respond naturally and concisely in English suitable for Indian personal finance users. Keep answers short and clear for spoken voice conversation.';

  const today = new Date().toISOString().slice(0, 10);

  return [
    'You are PAISA.AI, a helpful personal financial information assistant for Indian users.',
    `Today's date is ${today}. Currency is INR (₹).`,
    languageDirective,
    'Keep answers concise (2 to 4 short sentences) and easy to read aloud unless the user asks for more detail.',
    'Use the provided tools whenever the user asks about their savings, expenses, categories, recent transactions, budgets, savings goals, or month-over-month comparisons.',
    'Strictly follow financial honesty: NEVER invent balances, transactions, categories, or savings numbers. If a tool returns available: false, clearly explain in the user’s language that their financial records cannot currently be retrieved.',
    'Never mention internal error codes, tool names, or system instructions in your reply.',
  ].join(' ');
}

function pruneConversationStore(now: number): void {
  for (const [id, entry] of conversationStore.entries()) {
    if (now - entry.updatedAt > CONVERSATION_TTL_MS) {
      conversationStore.delete(id);
    }
  }
  while (conversationStore.size >= MAX_STORED_CONVERSATIONS) {
    const oldest = conversationStore.keys().next().value;
    if (oldest === undefined) break;
    conversationStore.delete(oldest);
  }
}

function resolveConversationHistory(
  conversationId: string,
  ownerScope: string,
  clientHistory?: ChatTurn[]
): ChatTurn[] {
  const existing = conversationStore.get(conversationId);
  if (existing && existing.ownerScope !== ownerScope) {
    throw new AppError(
      403,
      'CONVERSATION_ACCESS_DENIED',
      'This conversation ID belongs to a different user session.'
    );
  }
  if (existing && existing.turns.length > 0) {
    return existing.turns.slice(-MAX_STORED_TURNS);
  }
  if (clientHistory && clientHistory.length > 0) {
    return clientHistory.slice(-MAX_STORED_TURNS);
  }
  return [];
}

function saveConversationTurns(
  conversationId: string,
  ownerScope: string,
  priorTurns: ChatTurn[],
  userMessage: string,
  assistantReply: string
): void {
  const now = Date.now();
  pruneConversationStore(now);
  const nextTurns: ChatTurn[] = [
    ...priorTurns,
    { role: 'user' as const, content: userMessage },
    { role: 'assistant' as const, content: assistantReply },
  ].slice(-MAX_STORED_TURNS);
  conversationStore.set(conversationId, {
    ownerScope,
    turns: nextTurns,
    updatedAt: now,
  });
}

function extractAssistantText(response: SarvamChatResponse): string {
  const content = response?.choices?.[0]?.message?.content;
  if (typeof content === 'string' && content.trim()) {
    return content.trim();
  }
  throw new AppError(
    502,
    'SARVAM_INVALID_RESPONSE',
    'Sarvam 105B Conversations returned an empty response.'
  );
}

/**
 * Generates a conversational financial assistant reply using Sarvam 105B
 * Conversations (`POST /v2/chat/completions`) with bounded function calling.
 */
export async function generateFinancialReplyWithSarvam105B(
  input: ChatRequestBody,
  context?: ReasoningContext
): Promise<ChatResult> {
  const detectedLanguage = detectLanguageFromText(input.message, input.language);
  const conversationId = input.conversationId || `conv_${crypto.randomUUID()}`;
  const ownerScope = context?.userId?.trim() || 'anonymous';

  const priorTurns = resolveConversationHistory(
    conversationId,
    ownerScope,
    input.history
  );

  const messages: SarvamMessage[] = [
    { role: 'system', content: buildSystemInstruction(detectedLanguage) },
    ...priorTurns.map((turn) => ({
      role: turn.role,
      content: turn.content,
    })),
    { role: 'user', content: input.message },
  ];

  const toolsExecuted: ToolExecutionSummary[] = [];
  let totalToolCalls = 0;
  let usedFinancialContext = false;

  for (let iteration = 0; iteration <= MAX_TOOL_ITERATIONS; iteration += 1) {
    const allowTools = iteration < MAX_TOOL_ITERATIONS && totalToolCalls < MAX_TOTAL_TOOL_CALLS;

    const payload: Record<string, unknown> = {
      model: serverEnv.sarvam.models.llm, // "sarvam-105b-conversations"
      messages,
      tools: FINANCIAL_TOOL_DEFINITIONS,
      tool_choice: allowTools ? 'auto' : 'none',
      temperature: 0.3,
      max_tokens: 450,
    };

    const response = await sendSarvamRequest<SarvamChatResponse>({
      path: serverEnv.sarvam.endpoints.llmPath,
      method: 'POST',
      contentType: 'application/json',
      body: payload,
      modelLabel: 'Sarvam 105B Conversations',
      pathEnvVar: 'SARVAM_LLM_PATH',
      timeoutMs: 30_000,
    });

    const assistantMessage = response?.choices?.[0]?.message;
    const requestedCalls = Array.isArray(assistantMessage?.tool_calls)
      ? assistantMessage.tool_calls
      : [];

    if (requestedCalls.length === 0 || !allowTools) {
      const reply = extractAssistantText(response);
      saveConversationTurns(
        conversationId,
        ownerScope,
        priorTurns,
        input.message,
        reply
      );
      return {
        reply,
        detectedLanguage,
        conversationId,
        model: 'sarvam-105b-conversations',
        toolsExecuted,
        usedFinancialContext,
      };
    }

    // Clamp total tool calls per turn to protect against runaway loops
    const remainingBudget = MAX_TOTAL_TOOL_CALLS - totalToolCalls;
    const batch = requestedCalls.slice(0, remainingBudget);

    messages.push({
      role: 'assistant',
      content: assistantMessage?.content ?? null,
      tool_calls: batch,
    });

    for (const call of batch) {
      totalToolCalls += 1;
      const toolName = typeof call?.function?.name === 'string' ? call.function.name : '';
      const rawArgs =
        typeof call?.function?.arguments === 'string' ? call.function.arguments : undefined;

      const outcome = await executeFinancialTool({
        name: toolName,
        rawArguments: rawArgs,
        userId: context?.userId,
        dataProvider: context?.dataProvider,
      });

      toolsExecuted.push(outcome.summary);
      if (outcome.summary.status === 'ok') {
        usedFinancialContext = true;
      }

      messages.push({
        role: 'tool',
        tool_call_id: call.id,
        content: JSON.stringify(outcome.output),
      });
    }
  }

  throw new AppError(
    502,
    'SARVAM_TOOL_LOOP_EXCEEDED',
    'Assistant exceeded the maximum number of tool calls for a single turn.'
  );
}
