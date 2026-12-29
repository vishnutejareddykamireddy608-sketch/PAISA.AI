/**
 * Shared Backend API Contracts for PAISA.AI
 * -----------------------------------------
 * Keeps request/response envelopes consistent across all `/api/*` endpoints
 * and decouples Express routes from future Sarvam AI and database implementations.
 */

export type SupportedVoiceLanguage = 'en-IN' | 'hi-IN' | 'te-IN';

export const SUPPORTED_VOICE_LANGUAGES: readonly SupportedVoiceLanguage[] = [
  'en-IN',
  'hi-IN',
  'te-IN',
] as const;

export type TranscribeLanguage = SupportedVoiceLanguage | 'unknown';

export const ALLOWED_TRANSCRIBE_LANGUAGES: readonly TranscribeLanguage[] = [
  'en-IN',
  'hi-IN',
  'te-IN',
  'unknown',
] as const;

export const ALLOWED_AUDIO_MIME_TYPES: readonly string[] = [
  'audio/wav',
  'audio/wave',
  'audio/x-wav',
  'audio/vnd.wave',
  'audio/mpeg',
  'audio/mp3',
  'audio/aac',
  'audio/x-aac',
  'audio/flac',
  'audio/x-flac',
  'audio/ogg',
  'audio/opus',
  'audio/mp4',
  'audio/x-m4a',
  'audio/m4a',
  'audio/aiff',
  'audio/x-aiff',
  'audio/amr',
  'audio/x-ms-wma',
  'audio/webm',
] as const;

export interface ApiErrorBody {
  success: false;
  error: {
    code: string;
    message: string;
    details?: unknown;
  };
  requestId?: string;
}

export interface ApiSuccessBody<T> {
  success: true;
  data: T;
  requestId?: string;
}

export interface AuthenticatedUser {
  uid: string;
  email?: string;
  displayName?: string;
  provider: 'firebase' | 'oauth' | 'custom';
}

export interface ChatTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface TranscribeRequestBody {
  audioBase64: string;
  mimeType: string;
  language: SupportedVoiceLanguage;
}

export interface TranscribeAudioInput {
  buffer: Buffer;
  filename: string;
  mimeType: string;
  language?: TranscribeLanguage;
  durationSec?: number;
}

export interface TranscribeResult {
  transcript: string;
  detectedLanguage?: string;
  languageProbability?: number;
  requestId?: string;
  model: 'saaras:v4';
  mode: 'transcribe';
}

export interface ToolExecutionSummary {
  name: string;
  status: 'ok' | 'unavailable' | 'invalid_args' | 'denied';
  durationMs: number;
}

export interface ChatRequestBody {
  message: string;
  language?: SupportedVoiceLanguage;
  conversationId?: string;
  history?: ChatTurn[];
  includeFinancialContext?: boolean;
}

export interface ChatResult {
  reply: string;
  detectedLanguage: SupportedVoiceLanguage;
  conversationId: string;
  model: 'sarvam-105b-conversations';
  toolsExecuted: ToolExecutionSummary[];
  usedFinancialContext: boolean;
}

export interface SpeakRequestBody {
  text: string;
  language: SupportedVoiceLanguage;
  speaker?: string;
}

export interface SpeakResult {
  audioBase64: string;
  mimeType: string;
  codec: 'mp3';
  language: SupportedVoiceLanguage;
  model: 'bulbul:v4-flash';
  speaker: string;
  requestId?: string;
}

export interface ConversationRequestBody {
  audioBase64?: string;
  mimeType?: string;
  message?: string;
  language: SupportedVoiceLanguage;
  history?: ChatTurn[];
  speaker?: string;
  includeAudio?: boolean;
  includeFinancialContext?: boolean;
}

export interface ConversationResult {
  transcription: TranscribeResult | null;
  chat: ChatResult;
  speech: SpeakResult | null;
}

export type TransactionType = 'expense' | 'income';

export interface BackendTransaction {
  id: string;
  userId: string;
  date: string; // YYYY-MM-DD
  merchant: string;
  note: string;
  category: string;
  type: TransactionType;
  amount: number;
  paymentMethod: string;
}

export interface BackendSavingsGoal {
  id: string;
  userId: string;
  name: string;
  category: string;
  targetAmount: number;
  currentAmount: number;
  deadline: string;
  monthlyTarget: number;
}

export interface BackendFinancialSummary {
  monthKey: string;
  monthIncome: number;
  monthExpenses: number;
  monthInvestments: number;
  monthSavings: number;
  savingsRate: number;
  availableBalance: number;
  totalSavings: number;
  previousMonthExpenses: number;
  expenseChangePct: number;
  transactionCount: number;
}
