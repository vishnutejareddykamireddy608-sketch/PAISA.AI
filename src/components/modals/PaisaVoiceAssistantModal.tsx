import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Check,
  Copy,
  Loader2,
  Mic,
  Pause,
  Play,
  RotateCcw,
  Send,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from 'lucide-react';
import {
  base64AudioToObjectUrl,
  chatWithSarvam105B,
  synthesizeSpeechWithBulbulV4Flash,
  transcribeAudioWithSaarasV4,
  type ChatTurnPayload,
  type ToolExecutionSummary,
  type TranscribeApiLanguage,
} from '../../services/sarvamService';
import type { VoiceLanguage } from '../../types/finance';
import { SUGGESTED_VOICE_QUESTIONS } from '../dashboard/PaisaAiAssistantCard';

const MAX_RECORDING_SECONDS = 30;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const MAX_TTS_TEXT_CHARS = 2500;
const MODAL_WAVE_BARS = [
  0.35, 0.62, 0.45, 0.92, 0.56, 1.0, 0.72, 0.48, 0.88, 0.64, 0.78, 0.38, 0.7, 0.52,
];

interface LanguageOption {
  code: TranscribeApiLanguage;
  label: string;
  nativeLabel?: string;
}

const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'te-IN', label: 'Telugu', nativeLabel: 'తెలుగు' },
  { code: 'hi-IN', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'en-IN', label: 'English', nativeLabel: 'India' },
  { code: 'unknown', label: 'Auto' },
];

type AssistantPhase = 'idle' | 'listening' | 'processing' | 'thinking';

interface MessageAudioState {
  status: 'idle' | 'loading' | 'ready' | 'error';
  blobUrl?: string;
  speaker?: string;
  error?: string;
  autoplayBlocked?: boolean;
}

interface ConversationMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  language?: string;
  source?: 'microphone' | 'upload' | 'prompt' | 'typed';
  filename?: string;
  requestId?: string;
  model?: 'saaras:v4' | 'sarvam-105b-conversations';
  toolsExecuted?: ToolExecutionSummary[];
  timestamp: string;
}

function detectClientLanguage(text: string, fallback: TranscribeApiLanguage): string {
  if (/[\u0C00-\u0C7F]/.test(text)) return 'te-IN';
  if (/[\u0900-\u097F]/.test(text)) return 'hi-IN';
  return fallback;
}

function toSupportedVoiceLanguage(code: string | undefined, fallback: VoiceLanguage): VoiceLanguage {
  if (code === 'te-IN' || code === 'hi-IN' || code === 'en-IN') return code;
  return fallback;
}

/**
 * Safely keeps TTS input within Bulbul v4 Flash's 2,500-character REST limit
 * at a clean sentence/word boundary without altering native script.
 */
function clipForTts(text: string): string {
  const trimmed = text.trim();
  if (trimmed.length <= MAX_TTS_TEXT_CHARS) return trimmed;
  const slice = trimmed.slice(0, MAX_TTS_TEXT_CHARS);
  const lastSentence = Math.max(slice.lastIndexOf('.'), slice.lastIndexOf('।'), slice.lastIndexOf('!'), slice.lastIndexOf('?'));
  if (lastSentence > MAX_TTS_TEXT_CHARS * 0.6) {
    return slice.slice(0, lastSentence + 1).trim();
  }
  const lastSpace = slice.lastIndexOf(' ');
  return (lastSpace > 0 ? slice.slice(0, lastSpace) : slice).trim();
}

function getLanguageDisplay(code?: string): string {
  if (!code) return 'Unknown';
  if (code === 'te-IN') return 'Telugu (te-IN)';
  if (code === 'hi-IN') return 'Hindi (hi-IN)';
  if (code === 'en-IN') return 'English (en-IN)';
  if (code === 'unknown') return 'Auto-detect';
  return code;
}

function readAudioDuration(file: Blob): Promise<number | undefined> {
  return new Promise((resolve) => {
    const objectUrl = URL.createObjectURL(file);
    const audio = new Audio();
    const cleanup = () => {
      audio.src = '';
      URL.revokeObjectURL(objectUrl);
    };
    audio.preload = 'metadata';
    audio.onloadedmetadata = () => {
      const duration = Number.isFinite(audio.duration) ? audio.duration : undefined;
      cleanup();
      resolve(duration);
    };
    audio.onerror = () => {
      cleanup();
      resolve(undefined);
    };
    audio.src = objectUrl;
  });
}

function pickRecorderMimeType(): string | undefined {
  if (typeof MediaRecorder === 'undefined') return undefined;
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/ogg;codecs=opus',
    'audio/mp4',
  ];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type));
}

function extensionForMime(mimeType: string): string {
  if (mimeType.includes('ogg')) return 'ogg';
  if (mimeType.includes('mp4')) return 'm4a';
  if (mimeType.includes('wav')) return 'wav';
  if (mimeType.includes('mpeg') || mimeType.includes('mp3')) return 'mp3';
  return 'webm';
}

function formatTimestamp(): string {
  return new Date().toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function toChatHistory(messages: ConversationMessage[]): ChatTurnPayload[] {
  return messages.slice(-16).map((m) => ({
    role: m.role,
    content: m.text,
  }));
}

interface PaisaVoiceAssistantModalProps {
  open: boolean;
  initialQuestion?: string | null;
  defaultLanguage?: VoiceLanguage;
  onClose: () => void;
}

export function PaisaVoiceAssistantModal({
  open,
  initialQuestion,
  defaultLanguage = 'en-IN',
  onClose,
}: PaisaVoiceAssistantModalProps) {
  const [language, setLanguage] = useState<TranscribeApiLanguage>(defaultLanguage);
  const [phase, setPhase] = useState<AssistantPhase>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [messages, setMessages] = useState<ConversationMessage[]>([]);
  const [draftText, setDraftText] = useState('');
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Bulbul v4 Flash playback & per-message audio cache state
  const [audioByMessageId, setAudioByMessageId] = useState<Record<string, MessageAudioState>>({});
  const [activeAudioMsgId, setActiveAudioMsgId] = useState<string | null>(null);
  const [playbackState, setPlaybackState] = useState<'idle' | 'playing' | 'paused'>('idle');

  const conversationIdRef = useRef<string | undefined>(undefined);
  const messagesRef = useRef<ConversationMessage[]>([]);
  const audioCacheRef = useRef<Map<string, string>>(new Map());
  const inFlightTtsIdsRef = useRef<Set<string>>(new Set());
  const ttsAbortRef = useRef<AbortController | null>(null);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);
  const playbackGenRef = useRef(0);
  const modalOpenRef = useRef(open);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const recordingStartRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const lastInjectedQuestionRef = useRef<string | null>(null);
  const abortClosingRef = useRef(false);

  useEffect(() => {
    messagesRef.current = messages;
  }, [messages]);

  useEffect(() => {
    modalOpenRef.current = open;
  }, [open]);

  const stopAudioPlayback = (cancelInFlight = false) => {
    playbackGenRef.current += 1;

    if (cancelInFlight && ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }

    const audio = audioElementRef.current;
    if (audio) {
      audio.onplay = null;
      audio.onpause = null;
      audio.onended = null;
      audio.onerror = null;
      try {
        audio.pause();
        audio.currentTime = 0;
        audio.removeAttribute('src');
        audio.load();
      } catch {
        // ignore audio reset issues
      }
      audioElementRef.current = null;
    }
    setActiveAudioMsgId(null);
    setPlaybackState('idle');
  };

  const revokeAllAudioUrls = () => {
    audioCacheRef.current.forEach((url) => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // ignore revoke errors
      }
    });
    audioCacheRef.current.clear();
    inFlightTtsIdsRef.current.clear();
    setAudioByMessageId({});
  };

  const playBlobUrl = async (messageId: string, blobUrl: string, generation: number) => {
    if (!modalOpenRef.current || generation !== playbackGenRef.current) return;

    // Stop any currently playing audio so replies never overlap
    const prev = audioElementRef.current;
    if (prev) {
      prev.onplay = null;
      prev.onpause = null;
      prev.onended = null;
      prev.onerror = null;
      try {
        prev.pause();
        prev.removeAttribute('src');
        prev.load();
      } catch {
        // ignore
      }
      audioElementRef.current = null;
    }

    const audio = new Audio(blobUrl);
    audio.preload = 'auto';
    audioElementRef.current = audio;
    setActiveAudioMsgId(messageId);

    audio.onplay = () => {
      if (generation === playbackGenRef.current) {
        setPlaybackState('playing');
      }
    };
    audio.onpause = () => {
      if (generation === playbackGenRef.current && !audio.ended) {
        setPlaybackState('paused');
      }
    };
    audio.onended = () => {
      if (generation === playbackGenRef.current) {
        setPlaybackState('idle');
        setActiveAudioMsgId(null);
        audioElementRef.current = null;
      }
    };
    audio.onerror = () => {
      if (generation === playbackGenRef.current) {
        setPlaybackState('idle');
        setActiveAudioMsgId(null);
        audioElementRef.current = null;
        setAudioByMessageId((prevMap) => ({
          ...prevMap,
          [messageId]: {
            ...prevMap[messageId],
            status: 'error',
            error: 'Browser could not play the generated MP3 audio.',
          },
        }));
      }
    };

    try {
      await audio.play();
      if (generation === playbackGenRef.current) {
        setAudioByMessageId((prevMap) => ({
          ...prevMap,
          [messageId]: { ...prevMap[messageId], autoplayBlocked: false },
        }));
      }
    } catch (playErr) {
      if (generation !== playbackGenRef.current) return;
      const errName = playErr instanceof Error ? playErr.name : '';
      if (errName === 'NotAllowedError') {
        // Autoplay prevented by browser policy; keep audio cached for instant manual Play
        setPlaybackState('idle');
        setActiveAudioMsgId(null);
        audioElementRef.current = null;
        setAudioByMessageId((prevMap) => ({
          ...prevMap,
          [messageId]: {
            ...prevMap[messageId],
            status: 'ready',
            autoplayBlocked: true,
          },
        }));
      } else {
        setPlaybackState('idle');
        setActiveAudioMsgId(null);
        audioElementRef.current = null;
        setAudioByMessageId((prevMap) => ({
          ...prevMap,
          [messageId]: {
            ...prevMap[messageId],
            status: 'error',
            error: 'Unable to play generated audio. Tap Retry to try again.',
          },
        }));
      }
    }
  };

  const synthesizeAndPlayMessage = async (
    messageId: string,
    text: string,
    msgLanguage: VoiceLanguage,
    options?: { forceRetry?: boolean }
  ) => {
    if (!modalOpenRef.current) return;

    // Reuse cached MP3 URL immediately to prevent duplicate TTS API calls
    const cachedUrl = audioCacheRef.current.get(messageId);
    if (cachedUrl && !options?.forceRetry) {
      const gen = playbackGenRef.current + 1;
      playbackGenRef.current = gen;
      await playBlobUrl(messageId, cachedUrl, gen);
      return;
    }

    // Avoid launching duplicate in-flight synthesis for the same message
    if (inFlightTtsIdsRef.current.has(messageId)) return;

    // Cancel any older in-flight TTS request so stale audio cannot play after a newer reply
    if (ttsAbortRef.current) {
      ttsAbortRef.current.abort();
      ttsAbortRef.current = null;
    }
    stopAudioPlayback(false);

    const controller = new AbortController();
    ttsAbortRef.current = controller;
    const generation = playbackGenRef.current;
    inFlightTtsIdsRef.current.add(messageId);

    setAudioByMessageId((prevMap) => ({
      ...prevMap,
      [messageId]: { status: 'loading' },
    }));

    try {
      const safeText = clipForTts(text);
      const speech = await synthesizeSpeechWithBulbulV4Flash({
        text: safeText,
        language: msgLanguage,
        signal: controller.signal,
      });

      inFlightTtsIdsRef.current.delete(messageId);
      if (ttsAbortRef.current === controller) {
        ttsAbortRef.current = null;
      }

      if (!modalOpenRef.current) return;

      const blobUrl = base64AudioToObjectUrl(speech.audioBase64, speech.mimeType);
      const oldUrl = audioCacheRef.current.get(messageId);
      if (oldUrl && oldUrl !== blobUrl) {
        try {
          URL.revokeObjectURL(oldUrl);
        } catch {
          // ignore
        }
      }
      audioCacheRef.current.set(messageId, blobUrl);

      setAudioByMessageId((prevMap) => ({
        ...prevMap,
        [messageId]: {
          status: 'ready',
          blobUrl,
          speaker: speech.speaker,
        },
      }));

      // Only auto-play if no newer turn or close superseded this generation
      if (generation === playbackGenRef.current && modalOpenRef.current) {
        await playBlobUrl(messageId, blobUrl, generation);
      }
    } catch (err) {
      inFlightTtsIdsRef.current.delete(messageId);
      if (ttsAbortRef.current === controller) {
        ttsAbortRef.current = null;
      }
      if (err instanceof Error && err.name === 'AbortError') {
        setAudioByMessageId((prevMap) => ({
          ...prevMap,
          [messageId]: prevMap[messageId]?.blobUrl
            ? { ...prevMap[messageId], status: 'ready' }
            : { status: 'idle' },
        }));
        return;
      }
      if (!modalOpenRef.current) return;
      setAudioByMessageId((prevMap) => ({
        ...prevMap,
        [messageId]: {
          status: 'error',
          error:
            err instanceof Error
              ? err.message
              : 'Voice generation failed. Text answer is still available.',
        },
      }));
    }
  };

  const handleTogglePlayPause = (msg: ConversationMessage) => {
    const state = audioByMessageId[msg.id];
    const audio = audioElementRef.current;

    if (activeAudioMsgId === msg.id && audio) {
      if (playbackState === 'playing') {
        audio.pause();
        return;
      }
      if (playbackState === 'paused') {
        void audio.play().catch(() => {
          setPlaybackState('idle');
        });
        return;
      }
    }

    if (state?.blobUrl) {
      const gen = playbackGenRef.current + 1;
      playbackGenRef.current = gen;
      void playBlobUrl(msg.id, state.blobUrl, gen);
      return;
    }

    const fallbackLang = language === 'unknown' ? defaultLanguage : language;
    const msgLang = toSupportedVoiceLanguage(msg.language, fallbackLang);
    void synthesizeAndPlayMessage(msg.id, msg.text, msgLang, { forceRetry: false });
  };

  const handleReplayMessage = (msg: ConversationMessage) => {
    const cachedUrl = audioCacheRef.current.get(msg.id);
    if (cachedUrl) {
      const gen = playbackGenRef.current + 1;
      playbackGenRef.current = gen;
      void playBlobUrl(msg.id, cachedUrl, gen);
      return;
    }
    const fallbackLang = language === 'unknown' ? defaultLanguage : language;
    const msgLang = toSupportedVoiceLanguage(msg.language, fallbackLang);
    void synthesizeAndPlayMessage(msg.id, msg.text, msgLang, { forceRetry: true });
  };

  const clearTimer = () => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
  };

  const releaseMicrophone = () => {
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
  };

  const stopActiveCapture = (discard: boolean) => {
    abortClosingRef.current = discard;
    clearTimer();
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        releaseMicrophone();
      }
    } else {
      releaseMicrophone();
    }
    if (discard) {
      chunksRef.current = [];
      setPhase('idle');
      setElapsedSec(0);
    }
  };

  const sendMessageToSarvam105B = async (
    text: string,
    options: {
      source: 'microphone' | 'upload' | 'prompt' | 'typed';
      detectedLanguage?: string;
      filename?: string;
      requestId?: string;
      skipUserBubble?: boolean;
      historySnapshot?: ChatTurnPayload[];
    }
  ) => {
    const cleaned = text.trim();
    if (!cleaned) {
      setError('No speech or message text detected. Please try again.');
      setPhase('idle');
      return;
    }

    // Stop any previous audio playback/synthesis before starting a new turn
    stopAudioPlayback(true);

    const historyBeforeTurn = options.historySnapshot ?? toChatHistory(messagesRef.current);

    if (!options.skipUserBubble) {
      const userMsg: ConversationMessage = {
        id: options.requestId || `user-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        role: 'user',
        text: cleaned,
        language: options.detectedLanguage || detectClientLanguage(cleaned, language),
        source: options.source,
        filename: options.filename,
        requestId: options.requestId,
        model:
          options.source === 'microphone' || options.source === 'upload'
            ? 'saaras:v4'
            : undefined,
        timestamp: formatTimestamp(),
      };
      setMessages((prev) => [...prev, userMsg]);
    }

    setError('');
    setPhase('thinking');

    const requestedLang: VoiceLanguage | undefined =
      options.detectedLanguage === 'te-IN' ||
      options.detectedLanguage === 'hi-IN' ||
      options.detectedLanguage === 'en-IN'
        ? options.detectedLanguage
        : language === 'unknown'
        ? undefined
        : language;

    try {
      const result = await chatWithSarvam105B({
        message: cleaned,
        language: requestedLang,
        conversationId: conversationIdRef.current,
        history: historyBeforeTurn,
      });

      if (abortClosingRef.current || !modalOpenRef.current) return;

      conversationIdRef.current = result.conversationId;
      const assistantId = `ai-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const assistantMsg: ConversationMessage = {
        id: assistantId,
        role: 'assistant',
        text: result.reply,
        language: result.detectedLanguage,
        model: result.model,
        toolsExecuted: result.toolsExecuted,
        timestamp: formatTimestamp(),
      };

      // Display the text reply immediately without blocking on TTS generation
      setMessages((prev) => [...prev, assistantMsg]);
      setPhase('idle');
      setElapsedSec(0);

      // Automatically synthesize & play with Sarvam Bulbul v4 Flash
      const fallbackLang = language === 'unknown' ? defaultLanguage : language;
      const ttsLang = toSupportedVoiceLanguage(result.detectedLanguage, fallbackLang);
      void synthesizeAndPlayMessage(assistantId, result.reply, ttsLang);
    } catch (err) {
      if (!abortClosingRef.current) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to reach PAISA AI right now. Please try again.'
        );
        setPhase('idle');
        setElapsedSec(0);
      }
    }
  };

  // Sync preferred language when modal opens; stop audio immediately on close
  useEffect(() => {
    if (open) {
      setLanguage(defaultLanguage);
      abortClosingRef.current = false;
    } else {
      stopActiveCapture(true);
      stopAudioPlayback(true);
      setError('');
      lastInjectedQuestionRef.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultLanguage]);

  // Automatically ask clicked suggested question when opened from dashboard card
  useEffect(() => {
    if (!open || !initialQuestion) return;
    if (lastInjectedQuestionRef.current === initialQuestion) return;
    lastInjectedQuestionRef.current = initialQuestion;
    void sendMessageToSarvam105B(initialQuestion, {
      source: 'prompt',
      detectedLanguage: 'en-IN',
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, initialQuestion]);

  // Lock page scroll and close on Escape while modal is open
  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  // Release microphone, audio playback, and blob URLs on unmount
  useEffect(() => {
    return () => {
      stopActiveCapture(true);
      stopAudioPlayback(true);
      revokeAllAudioUrls();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto-scroll to newest turn
  useEffect(() => {
    if (open && scrollEndRef.current) {
      scrollEndRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [messages, phase, open]);

  const submitForTranscriptionAndChat = async (
    blob: Blob,
    filename: string,
    source: 'microphone' | 'upload',
    durationSec?: number
  ) => {
    stopAudioPlayback(true);
    setError('');
    setPhase('processing');
    try {
      const result = await transcribeAudioWithSaarasV4(
        blob,
        filename,
        language,
        durationSec
      );
      if (abortClosingRef.current || !modalOpenRef.current) return;

      const transcript = result.transcript?.trim() ?? '';
      if (!transcript) {
        setError('No speech was detected in this recording. Speak clearly and try again.');
        setPhase('idle');
        setElapsedSec(0);
        return;
      }

      const historySnapshot = toChatHistory(messagesRef.current);
      const userMsg: ConversationMessage = {
        id: result.requestId || `stt-${Date.now()}`,
        role: 'user',
        text: transcript,
        language: result.detectedLanguage || detectClientLanguage(transcript, language),
        source,
        filename,
        requestId: result.requestId,
        model: result.model,
        timestamp: formatTimestamp(),
      };
      setMessages((prev) => [...prev, userMsg]);

      await sendMessageToSarvam105B(transcript, {
        source,
        detectedLanguage:
          result.detectedLanguage || (language === 'unknown' ? undefined : language),
        filename,
        requestId: result.requestId,
        skipUserBubble: true,
        historySnapshot,
      });
    } catch (err) {
      if (!abortClosingRef.current) {
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to transcribe audio right now. Please try again.'
        );
        setPhase('idle');
        setElapsedSec(0);
      }
    }
  };

  const handleStartListening = async () => {
    stopAudioPlayback(true);
    setError('');
    abortClosingRef.current = false;

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setError(
        'Audio recording is not supported in this browser or context (requires HTTPS). You can use Upload Audio or type a message below.'
      );
      return;
    }

    const policy = document as Document & {
      permissionsPolicy?: { allowsFeature?: (name: string) => boolean };
      featurePolicy?: { allowsFeature?: (name: string) => boolean };
    };
    const micAllowed =
      policy.permissionsPolicy?.allowsFeature?.('microphone') ??
      policy.featurePolicy?.allowsFeature?.('microphone');
    if (micAllowed === false) {
      setError(
        'Microphone access is blocked by the preview frame permission policy. Open the app in its own browser tab, use Upload Audio, or type below.'
      );
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            echoCancellation: true,
            noiseSuppression: true,
            autoGainControl: true,
          },
        });
      } catch (constraintErr) {
        if (constraintErr instanceof Error && constraintErr.name === 'OverconstrainedError') {
          stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        } else {
          throw constraintErr;
        }
      }
      mediaStreamRef.current = stream;

      const mimeType = pickRecorderMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);

      chunksRef.current = [];
      mediaRecorderRef.current = recorder;
      recordingStartRef.current = Date.now();

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onerror = () => {
        clearTimer();
        releaseMicrophone();
        setPhase('idle');
        setElapsedSec(0);
        setError('Microphone recording encountered an error. Please try again.');
      };

      recorder.onstop = () => {
        clearTimer();
        const wasDiscarded = abortClosingRef.current;
        const durationSec = Math.max(0.1, (Date.now() - recordingStartRef.current) / 1000);
        const recordedMime = recorder.mimeType || mimeType || 'audio/webm';
        const audioBlob = new Blob(chunksRef.current, { type: recordedMime });
        chunksRef.current = [];
        releaseMicrophone();

        if (wasDiscarded) return;

        if (audioBlob.size === 0) {
          setPhase('idle');
          setElapsedSec(0);
          setError('No audio was captured. Speak clearly and try again.');
          return;
        }

        const ext = extensionForMime(recordedMime);
        void submitForTranscriptionAndChat(
          audioBlob,
          `paisa-voice.${ext}`,
          'microphone',
          durationSec
        );
      };

      recorder.start(250);
      setPhase('listening');
      setElapsedSec(0);

      timerRef.current = window.setInterval(() => {
        const seconds = Math.floor((Date.now() - recordingStartRef.current) / 1000);
        setElapsedSec(seconds);
        if (seconds >= MAX_RECORDING_SECONDS) {
          stopActiveCapture(false);
        }
      }, 250);
    } catch (err) {
      releaseMicrophone();
      const name = err instanceof Error ? err.name : '';
      const msg = err instanceof Error ? err.message : '';
      if (name === 'SecurityError' || msg.toLowerCase().includes('policy')) {
        setError(
          'Microphone access is blocked by browser or frame security policy. Open the app in a new tab, use Upload Audio, or type below.'
        );
      } else if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setError(
          'Microphone permission was denied. Allow microphone access in your browser address bar, use Upload Audio, or type below.'
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setError('No microphone detected on this device. You can upload audio or type a question below.');
      } else if (name === 'NotReadableError' || name === 'TrackStartError') {
        setError('Your microphone is currently in use by another app or tab. Close it and try again.');
      } else {
        setError(msg ? `Unable to access microphone: ${msg}` : 'Unable to access microphone.');
      }
    }
  };

  const handleStopListening = () => {
    stopActiveCapture(false);
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setError('');
    if (file.size === 0) {
      setError('The selected audio file is empty.');
      return;
    }
    if (file.size > MAX_UPLOAD_BYTES) {
      setError('Audio file exceeds the 10 MB limit. Upload a shorter recording.');
      return;
    }
    const durationSec = await readAudioDuration(file);
    if (durationSec !== undefined && durationSec > MAX_RECORDING_SECONDS + 0.5) {
      setError(
        `Audio duration (${durationSec.toFixed(1)}s) exceeds the ${MAX_RECORDING_SECONDS}-second limit for Saaras v4 transcription.`
      );
      return;
    }
    void submitForTranscriptionAndChat(file, file.name, 'upload', durationSec);
  };

  const handleSendTyped = (event: React.FormEvent) => {
    event.preventDefault();
    if (phase !== 'idle') return;
    const text = draftText.trim();
    if (!text) return;
    setDraftText('');
    void sendMessageToSarvam105B(text, {
      source: 'typed',
    });
  };

  const handleSuggestedPrompt = (question: string) => {
    if (phase !== 'idle') return;
    void sendMessageToSarvam105B(question, {
      source: 'prompt',
      detectedLanguage: 'en-IN',
    });
  };

  const handleClear = () => {
    stopAudioPlayback(true);
    revokeAllAudioUrls();
    setMessages([]);
    conversationIdRef.current = undefined;
    setError('');
  };

  const handleCopy = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const isBusy = phase === 'processing' || phase === 'thinking';
  const isSpeaking = playbackState === 'playing';
  const anyAudioLoading = Object.values(audioByMessageId).some((a) => a.status === 'loading');

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-[110] flex items-center justify-center p-0 sm:p-5 bg-[#0f3a20]/60 backdrop-blur-sm"
          onClick={onClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="paisa-voice-modal-title"
            initial={{ opacity: 0, y: 18, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.985 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            onClick={(e) => e.stopPropagation()}
            className="w-full h-full sm:h-[min(88vh,780px)] sm:max-w-3xl bg-[#f7fbf8] text-[#0f3a20] sm:rounded-[24px] border border-[#c5dccb] shadow-2xl flex flex-col overflow-hidden"
          >
            {/* Header */}
            <header className="flex items-center justify-between gap-4 px-5 sm:px-6 py-4 bg-[#0f3a20] text-[#eaf4ec] shrink-0">
              <div className="min-w-0">
                <h2
                  id="paisa-voice-modal-title"
                  className="font-display text-lg font-semibold text-white leading-tight truncate"
                >
                  Talk to Your Money
                </h2>
                <p className="text-xs text-[#b9dec3] mt-0.5 truncate">
                  PAISA AI Assistant · Listen, Think &amp; Speak
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                {messages.length > 0 && (
                  <button
                    type="button"
                    onClick={handleClear}
                    disabled={isBusy}
                    className="inline-flex items-center gap-1.5 min-h-[38px] px-3 rounded-lg text-xs font-medium text-[#d3ead8] hover:text-white hover:bg-white/10 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">Clear</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Close PAISA AI Assistant"
                  className="w-10 h-10 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </header>

            {/* Language Selector Bar */}
            <div className="px-5 sm:px-6 py-3 bg-[#eaf4ec] border-b border-[#c5dccb] flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div
                role="group"
                aria-label="Voice assistant language"
                className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl bg-white border border-[#c5dccb]"
              >
                {LANGUAGE_OPTIONS.map((opt) => {
                  const active = language === opt.code;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      disabled={phase !== 'idle'}
                      onClick={() => setLanguage(opt.code)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                        active
                          ? 'bg-[#d3ead8] text-[#0f3a20] font-semibold'
                          : 'text-[#3d6a4b] hover:text-[#0f3a20]'
                      }`}
                    >
                      {opt.label}
                      {opt.nativeLabel && (
                        <span className="ml-1 opacity-80">{opt.nativeLabel}</span>
                      )}
                    </button>
                  );
                })}
              </div>

              <span className="text-[11px] text-[#3d6a4b] whitespace-nowrap">
                Replies spoken in your language · max {MAX_RECORDING_SECONDS}s audio
              </span>
            </div>

            {/* Conversation Stream */}
            <div className="flex-1 overflow-y-auto px-5 sm:px-6 py-5 space-y-4">
              {messages.length === 0 ? (
                <div className="h-full min-h-[200px] flex flex-col items-center justify-center text-center max-w-md mx-auto py-6">
                  <div className="w-16 h-16 rounded-full bg-[#d3ead8] text-[#1f6b3a] flex items-center justify-center mb-4">
                    <Mic className="w-7 h-7" />
                  </div>
                  <h3 className="font-display text-lg font-semibold text-[#0f3a20]">
                    Ready when you are
                  </h3>
                  <p className="mt-1.5 text-sm text-[#3d6a4b] leading-relaxed">
                    Speak or type in Telugu, Hindi, or English. Saaras v4 listens, Sarvam 105B thinks, and Bulbul v4 Flash speaks back in your language.
                  </p>

                  <div className="mt-5 flex flex-wrap justify-center gap-2">
                    {SUGGESTED_VOICE_QUESTIONS.map((q) => (
                      <button
                        key={q}
                        type="button"
                        disabled={phase !== 'idle'}
                        onClick={() => handleSuggestedPrompt(q)}
                        className="px-3 py-1.5 rounded-lg bg-white hover:bg-[#eaf4ec] disabled:opacity-50 border border-[#c5dccb] text-xs font-medium text-[#123d22] transition-colors cursor-pointer"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => {
                  if (msg.role === 'user') {
                    return (
                      <div key={msg.id} className="flex justify-end">
                        <div className="max-w-[88%] sm:max-w-[78%] rounded-2xl rounded-tr-sm bg-[#0f3a20] text-[#eaf4ec] px-4 py-3.5 shadow-sm">
                          <div className="flex items-center justify-between gap-3 text-[11px] text-[#b9dec3] mb-1.5">
                            <span>
                              {msg.source === 'microphone'
                                ? 'Voice input'
                                : msg.source === 'upload'
                                ? `Uploaded · ${msg.filename || 'audio'}`
                                : msg.source === 'prompt'
                                ? 'Suggested question'
                                : 'Typed message'}
                              {' · '}
                              {msg.timestamp}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopy(msg.id, msg.text)}
                              className="inline-flex items-center gap-1 text-[#d3ead8] hover:text-white cursor-pointer whitespace-nowrap"
                            >
                              {copiedId === msg.id ? (
                                <>
                                  <Check className="w-3 h-3" />
                                  <span>Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>Copy</span>
                                </>
                              )}
                            </button>
                          </div>

                          <p
                            lang={msg.language || language}
                            className="text-[15px] font-medium text-white leading-relaxed whitespace-pre-wrap break-words"
                          >
                            {msg.text}
                          </p>

                          {(msg.model || msg.language) && (
                            <div className="mt-2 pt-2 border-t border-white/15 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] font-mono text-[#b9dec3]">
                              {msg.language && <span>{getLanguageDisplay(msg.language)}</span>}
                              {msg.model && <span>model: {msg.model}</span>}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  }

                  const audioState = audioByMessageId[msg.id];
                  const isThisActive = activeAudioMsgId === msg.id;
                  const isThisPlaying = isThisActive && playbackState === 'playing';
                  const isThisPaused = isThisActive && playbackState === 'paused';

                  return (
                    <div key={msg.id} className="flex justify-start">
                      <div className="max-w-[90%] sm:max-w-[80%] rounded-2xl rounded-tl-sm bg-white border border-[#c5dccb] px-4 py-3.5 text-[#0f3a20] shadow-xs">
                        <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                          <span className="inline-flex items-center gap-2 text-[11px] font-medium text-[#3d6a4b]">
                            <span>PAISA AI · {msg.timestamp}</span>
                            {isThisPlaying && (
                              <span className="inline-flex items-center gap-1 text-[#1f6b3a] font-semibold">
                                <span className="w-1.5 h-1.5 rounded-full bg-[#1f6b3a] animate-pulse" />
                                Speaking
                              </span>
                            )}
                          </span>
                          <button
                            type="button"
                            onClick={() => void handleCopy(msg.id, msg.text)}
                            className="inline-flex items-center gap-1 text-[11px] text-[#3d6a4b] hover:text-[#0f3a20] cursor-pointer whitespace-nowrap"
                          >
                            {copiedId === msg.id ? (
                              <>
                                <Check className="w-3 h-3 text-[#1f6b3a]" />
                                <span>Copied</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3 h-3" />
                                <span>Copy</span>
                              </>
                            )}
                          </button>
                        </div>

                        <p
                          lang={msg.language || 'en-IN'}
                          className="text-[14px] sm:text-[15px] text-[#0f3a20] leading-relaxed whitespace-pre-wrap break-words"
                        >
                          {msg.text}
                        </p>

                        {/* Bulbul v4 Flash Audio Playback Controls */}
                        <div className="mt-3 pt-2.5 border-t border-[#e1eee4] flex flex-wrap items-center gap-2">
                          {audioState?.status === 'loading' ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1f6b3a]">
                              <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                              <span>Generating voice…</span>
                            </span>
                          ) : audioState?.status === 'error' ? (
                            <div className="flex flex-wrap items-center gap-2.5 w-full">
                              <span className="text-[11px] text-rose-700 leading-snug">
                                {audioState.error || 'Voice generation unavailable.'}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const fallbackLang =
                                    language === 'unknown' ? defaultLanguage : language;
                                  const msgLang = toSupportedVoiceLanguage(
                                    msg.language,
                                    fallbackLang
                                  );
                                  void synthesizeAndPlayMessage(msg.id, msg.text, msgLang, {
                                    forceRetry: true,
                                  });
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-[11px] font-medium text-rose-800 cursor-pointer whitespace-nowrap"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>Retry voice</span>
                              </button>
                            </div>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => handleTogglePlayPause(msg)}
                                className="inline-flex items-center gap-1.5 min-h-[32px] px-3 py-1 rounded-lg bg-[#eaf4ec] hover:bg-[#d3ead8] border border-[#b4d4bd] text-xs font-medium text-[#0f3a20] transition-colors cursor-pointer whitespace-nowrap"
                              >
                                {isThisPlaying ? (
                                  <>
                                    <Pause className="w-3.5 h-3.5 text-[#1f6b3a]" />
                                    <span>Pause</span>
                                  </>
                                ) : (
                                  <>
                                    <Play className="w-3.5 h-3.5 text-[#1f6b3a]" />
                                    <span>{isThisPaused ? 'Resume' : 'Play voice'}</span>
                                  </>
                                )}
                              </button>

                              {audioState?.blobUrl && (
                                <button
                                  type="button"
                                  onClick={() => handleReplayMessage(msg)}
                                  className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-lg bg-white hover:bg-[#eaf4ec] border border-[#c5dccb] text-xs font-medium text-[#3d6a4b] hover:text-[#0f3a20] transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>Replay</span>
                                </button>
                              )}

                              {(isThisPlaying || isThisPaused) && (
                                <button
                                  type="button"
                                  onClick={() => stopAudioPlayback(false)}
                                  className="inline-flex items-center gap-1 min-h-[32px] px-2.5 py-1 rounded-lg bg-white hover:bg-rose-50 border border-[#c5dccb] hover:border-rose-200 text-xs font-medium text-[#3d6a4b] hover:text-rose-700 transition-colors cursor-pointer whitespace-nowrap"
                                >
                                  <Square className="w-3 h-3 fill-current" />
                                  <span>Stop</span>
                                </button>
                              )}

                              {audioState?.autoplayBlocked && !isThisPlaying && (
                                <span className="text-[11px] text-[#3d6a4b]">
                                  Tap Play voice to hear reply
                                </span>
                              )}
                            </>
                          )}

                          {audioState?.speaker && (
                            <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-mono text-[#588065]">
                              <Volume2 className="w-3 h-3" />
                              {audioState.speaker}
                            </span>
                          )}
                        </div>

                        <div className="mt-2 pt-2 border-t border-[#edf5ef] flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-mono text-[#588065]">
                          <span>{getLanguageDisplay(msg.language)}</span>
                          <span>model: {msg.model || 'sarvam-105b-conversations'}</span>
                          {msg.toolsExecuted && msg.toolsExecuted.length > 0 && (
                            <span>
                              tools:{' '}
                              {msg.toolsExecuted
                                .map((t) => `${t.name} (${t.status})`)
                                .join(', ')}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })
              )}

              {/* Live Transcribing / Thinking Status Bubbles */}
              {phase === 'processing' && (
                <div className="flex justify-end">
                  <div className="inline-flex items-center gap-2.5 rounded-2xl bg-[#d3ead8] text-[#0f3a20] px-4 py-3 text-sm font-medium border border-[#b4d4bd]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#1f6b3a] shrink-0" />
                    <span>Transcribing speech with Saaras v4…</span>
                  </div>
                </div>
              )}

              {phase === 'thinking' && (
                <div className="flex justify-start">
                  <div className="inline-flex items-center gap-2.5 rounded-2xl bg-white text-[#123d22] px-4 py-3 text-sm font-medium border border-[#c5dccb]">
                    <Loader2 className="w-4 h-4 animate-spin text-[#1f6b3a] shrink-0" />
                    <span>PAISA AI is thinking with Sarvam 105B…</span>
                  </div>
                </div>
              )}

              <div ref={scrollEndRef} />
            </div>

            {/* Inline Error Alert */}
            {error && (
              <div
                role="alert"
                className="mx-5 sm:mx-6 mb-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 flex items-start gap-2.5 text-xs text-rose-800 shrink-0"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
                <p className="leading-relaxed">{error}</p>
              </div>
            )}

            {/* Bottom Voice & Text Control Dock */}
            <footer className="px-5 sm:px-6 py-4 bg-white border-t border-[#c5dccb] shrink-0 space-y-3">
              {/* Waveform + Live Status */}
              <div className="flex flex-col items-center gap-1.5">
                <div
                  aria-hidden="true"
                  className="h-6 flex items-center justify-center gap-1"
                >
                  {MODAL_WAVE_BARS.map((peak, idx) => {
                    const isListening = phase === 'listening';
                    const isAnimated = isBusy || isSpeaking || anyAudioLoading;
                    return (
                      <motion.span
                        key={idx}
                        className={`w-[3px] h-5 rounded-full origin-center will-change-transform ${
                          isListening
                            ? 'bg-rose-500'
                            : isSpeaking
                            ? 'bg-[#1f6b3a]'
                            : isAnimated
                            ? 'bg-[#2f8a4c]'
                            : 'bg-[#b4d4bd]'
                        }`}
                        animate={
                          isListening
                            ? { scaleY: [0.24, peak, 0.28] }
                            : isSpeaking
                            ? { scaleY: [0.26, Math.max(0.5, peak), 0.26] }
                            : isAnimated
                            ? { scaleY: [0.22, 0.62, 0.22] }
                            : { scaleY: 0.22 }
                        }
                        transition={
                          isListening || isAnimated
                            ? {
                                duration: isListening
                                  ? 0.55 + (idx % 3) * 0.1
                                  : isSpeaking
                                  ? 0.5 + (idx % 4) * 0.08
                                  : 0.85,
                                repeat: Infinity,
                                ease: 'easeInOut',
                                delay: idx * 0.035,
                              }
                            : { duration: 0.18 }
                        }
                      />
                    );
                  })}
                </div>

                <p
                  role="status"
                  aria-live="polite"
                  className="text-xs font-medium text-[#123d22]"
                >
                  {phase === 'listening' && (
                    <span className="inline-flex items-center gap-2 text-rose-700 tabular-nums">
                      <span className="w-2 h-2 rounded-full bg-rose-600 animate-pulse" />
                      Listening · {String(elapsedSec).padStart(2, '0')}s / {MAX_RECORDING_SECONDS}s
                    </span>
                  )}
                  {phase === 'processing' && 'Transcribing audio with Saaras v4…'}
                  {phase === 'thinking' && 'Generating response with Sarvam 105B…'}
                  {phase === 'idle' && isSpeaking && (
                    <span className="inline-flex items-center gap-2 text-[#1f6b3a]">
                      <span className="w-2 h-2 rounded-full bg-[#1f6b3a] animate-pulse" />
                      Speaking reply with Bulbul v4 Flash…
                    </span>
                  )}
                  {phase === 'idle' && !isSpeaking && anyAudioLoading && 'Preparing voice with Bulbul v4 Flash…'}
                  {phase === 'idle' && !isSpeaking && !anyAudioLoading && 'Speak or type a message in Telugu, Hindi, or English'}
                </p>
              </div>

              {/* Typed message input */}
              <form onSubmit={handleSendTyped} className="flex items-center gap-2">
                <input
                  type="text"
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  disabled={phase !== 'idle'}
                  placeholder="Type a question in Telugu, Hindi, or English…"
                  className="flex-1 min-w-0 h-11 px-3.5 rounded-xl bg-[#f7fbf8] border border-[#c5dccb] focus:border-[#1f6b3a] text-sm text-[#0f3a20] placeholder:text-[#588065] outline-none disabled:opacity-60"
                />
                <button
                  type="submit"
                  disabled={phase !== 'idle' || !draftText.trim()}
                  aria-label="Send message"
                  className="inline-flex items-center justify-center w-11 h-11 rounded-xl bg-[#0f3a20] hover:bg-[#1f6b3a] disabled:opacity-45 text-white transition-colors cursor-pointer shrink-0"
                >
                  <Send className="w-4 h-4" />
                </button>
              </form>

              {/* Primary Voice Controls */}
              <div className="flex flex-wrap items-center justify-center gap-2.5">
                {phase !== 'listening' ? (
                  <button
                    type="button"
                    onClick={() => void handleStartListening()}
                    disabled={isBusy}
                    className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2 rounded-xl bg-[#1f6b3a] hover:bg-[#123d22] disabled:opacity-50 text-white text-sm font-semibold shadow-sm shadow-[#0f3a20]/15 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {isBusy ? (
                      <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                    ) : (
                      <Mic className="w-4 h-4 shrink-0" />
                    )}
                    <span>
                      {phase === 'processing'
                        ? 'Transcribing…'
                        : phase === 'thinking'
                        ? 'Thinking…'
                        : 'Start Listening'}
                    </span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleStopListening}
                    className="inline-flex items-center justify-center gap-2 min-h-[42px] px-5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold shadow-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Square className="w-3.5 h-3.5 fill-current shrink-0" />
                    <span>Stop &amp; Ask</span>
                  </button>
                )}

                {isSpeaking && phase === 'idle' && (
                  <button
                    type="button"
                    onClick={() => stopAudioPlayback(false)}
                    className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-white hover:bg-rose-50 border border-[#b4d4bd] hover:border-rose-200 text-[#0f3a20] hover:text-rose-700 text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Square className="w-3.5 h-3.5 fill-current shrink-0" />
                    <span>Stop Audio</span>
                  </button>
                )}

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="audio/*,.wav,.mp3,.m4a,.ogg,.opus,.flac,.aac,.webm,.aiff,.amr,.wma"
                  onChange={(e) => void handleFileChange(e)}
                  className="hidden"
                  aria-label="Upload audio clip"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={phase !== 'idle'}
                  className="inline-flex items-center justify-center gap-2 min-h-[42px] px-4 py-2 rounded-xl bg-[#eaf4ec] hover:bg-[#d3ead8] disabled:opacity-50 border border-[#b4d4bd] text-[#0f3a20] text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <Upload className="w-4 h-4 text-[#1f6b3a] shrink-0" />
                  <span>Upload Audio</span>
                </button>
              </div>

              <p className="text-center text-[11px] text-[#588065] leading-relaxed">
                Listen: Saaras v4 · Think: Sarvam 105B · Speak: Bulbul v4 Flash
              </p>
            </footer>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
}
