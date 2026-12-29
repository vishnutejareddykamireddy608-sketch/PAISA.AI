import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  Copy,
  Loader2,
  Mic,
  Server,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { motion } from 'framer-motion';
import type { CategoryBreakdownItem, FinancialSummary } from '../../types/finance';
import {
  transcribeAudioWithSaarasV4,
  type LiveSaarasTranscription,
  type TranscribeApiLanguage,
} from '../../services/sarvamService';

const MAX_RECORDING_SECONDS = 30;
const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const BAR_HEIGHTS = [16, 30, 22, 46, 28, 52, 38, 24, 48, 34, 40, 20, 36, 26];

interface LanguageOption {
  code: TranscribeApiLanguage;
  label: string;
  nativeLabel?: string;
}

const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'te-IN', label: 'Telugu', nativeLabel: 'తెలుగు' },
  { code: 'en-IN', label: 'English', nativeLabel: 'India' },
  { code: 'hi-IN', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'unknown', label: 'Auto-detect' },
];

interface TranscriptEntry extends LiveSaarasTranscription {
  id: string;
  source: 'microphone' | 'upload';
  filename: string;
  requestedLanguage: TranscribeApiLanguage;
  timestamp: string;
}

function getLanguageDisplay(code?: string): string {
  if (!code) return 'Unknown';
  if (code === 'te-IN') return 'Telugu (te-IN)';
  if (code === 'en-IN') return 'English (en-IN)';
  if (code === 'hi-IN') return 'Hindi (hi-IN)';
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

interface VoiceAssistantViewProps {
  summary: FinancialSummary;
  categoryBreakdown: CategoryBreakdownItem[];
}

export function VoiceAssistantView(_props: VoiceAssistantViewProps) {
  const [language, setLanguage] = useState<TranscribeApiLanguage>('te-IN');
  const [phase, setPhase] = useState<'idle' | 'recording' | 'processing'>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [entries, setEntries] = useState<TranscriptEntry[]>([]);
  const [latestEntry, setLatestEntry] = useState<TranscriptEntry | null>(null);
  const [error, setError] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const recordingStartRef = useRef<number>(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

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

  useEffect(() => {
    return () => {
      clearTimer();
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        try {
          mediaRecorderRef.current.stop();
        } catch {
          // ignore cleanup errors
        }
      }
      releaseMicrophone();
    };
  }, []);

  const submitForTranscription = async (
    blob: Blob,
    filename: string,
    source: 'microphone' | 'upload',
    durationSec?: number
  ) => {
    setError('');
    setPhase('processing');
    try {
      const result = await transcribeAudioWithSaarasV4(
        blob,
        filename,
        language,
        durationSec
      );
      const entry: TranscriptEntry = {
        ...result,
        id: result.requestId || `stt-${Date.now()}`,
        source,
        filename,
        requestedLanguage: language,
        timestamp: new Date().toLocaleTimeString('en-IN', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        }),
      };
      setLatestEntry(entry);
      setEntries((prev) => [entry, ...prev].slice(0, 12));
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Failed to transcribe audio. Please try again.'
      );
    } finally {
      setPhase('idle');
      setElapsedSec(0);
    }
  };

  const handleStartRecording = async () => {
    setError('');
    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setError(
        'Audio recording is not supported in this browser or context (requires HTTPS). You can use Upload Audio instead.'
      );
      return;
    }

    // Check iframe Permissions Policy before prompting if supported by the browser
    const policy = (
      document as Document & {
        permissionsPolicy?: { allowsFeature?: (name: string) => boolean };
        featurePolicy?: { allowsFeature?: (name: string) => boolean };
      }
    );
    const micAllowed =
      policy.permissionsPolicy?.allowsFeature?.('microphone') ??
      policy.featurePolicy?.allowsFeature?.('microphone');
    if (micAllowed === false) {
      setError(
        'Microphone access is blocked by the preview frame permission policy. Refresh the preview after permissions update, open the app directly in its own browser tab, or use Upload Audio.'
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
        const durationSec = Math.max(0.1, (Date.now() - recordingStartRef.current) / 1000);
        const recordedMime = recorder.mimeType || mimeType || 'audio/webm';
        const audioBlob = new Blob(chunksRef.current, { type: recordedMime });
        // Drop chunk references immediately after constructing upload blob
        chunksRef.current = [];
        releaseMicrophone();

        if (audioBlob.size === 0) {
          setPhase('idle');
          setElapsedSec(0);
          setError('No audio was captured. Speak clearly and try again.');
          return;
        }

        const ext = extensionForMime(recordedMime);
        void submitForTranscription(
          audioBlob,
          `paisa-recording.${ext}`,
          'microphone',
          durationSec
        );
      };

      recorder.start(250);
      setPhase('recording');
      setElapsedSec(0);

      timerRef.current = window.setInterval(() => {
        const seconds = Math.floor((Date.now() - recordingStartRef.current) / 1000);
        setElapsedSec(seconds);
        if (seconds >= MAX_RECORDING_SECONDS) {
          handleStopRecording();
        }
      }, 250);
    } catch (err) {
      releaseMicrophone();
      const name = err instanceof Error ? err.name : '';
      const msg = err instanceof Error ? err.message : '';
      if (name === 'SecurityError' || msg.toLowerCase().includes('policy')) {
        setError(
          'Microphone access is blocked by browser or frame security policy. Open the app directly in a new tab or use Upload Audio.'
        );
      } else if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setError(
          'Microphone permission was denied. Click the lock/camera icon in your browser address bar to allow microphone access, refresh, or use Upload Audio.'
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setError('No microphone detected on this device. You can upload an audio file instead.');
      } else if (name === 'NotReadableError' || name === 'TrackStartError') {
        setError('Your microphone is currently in use by another app or tab. Close it and try again.');
      } else {
        setError(
          msg ? `Unable to access microphone: ${msg}` : 'Unable to access microphone.'
        );
      }
    }
  };

  const handleStopRecording = () => {
    clearTimer();
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        releaseMicrophone();
        setPhase('idle');
      }
    }
  };

  const handleFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Reset input so selecting the same file again still triggers onChange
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
        `Audio duration (${durationSec.toFixed(1)}s) exceeds the ${MAX_RECORDING_SECONDS}-second limit for Saaras v4 REST transcription.`
      );
      return;
    }

    void submitForTranscription(file, file.name, 'upload', durationSec);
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

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* Main Saaras v4 Speech-to-Text Test Surface */}
        <section className="xl:col-span-8 glass-panel rounded-2xl p-6 sm:p-8 flex flex-col items-center text-center">
          {/* Language Selector */}
          <div
            className="inline-flex flex-wrap justify-center items-center gap-1 p-1 rounded-xl bg-white border border-[#c5dccb]"
            role="group"
            aria-label="Select speech recognition language"
          >
            {LANGUAGE_OPTIONS.map((opt) => {
              const active = language === opt.code;
              return (
                <button
                  key={opt.code}
                  type="button"
                  disabled={phase !== 'idle'}
                  onClick={() => setLanguage(opt.code)}
                  className={`px-3.5 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                    active
                      ? 'bg-[#d3ead8] text-[#123d22] font-semibold'
                      : 'text-[#3d6a4b] hover:text-[#1d4a2d]'
                  }`}
                >
                  {opt.label}
                  {opt.nativeLabel && (
                    <span className="ml-1.5 opacity-80">{opt.nativeLabel}</span>
                  )}
                </button>
              );
            })}
          </div>

          <p className="mt-4 text-xs text-[#3d6a4b]">
            Live Sarvam Saaras v4 Speech-to-Text · Original script preserved (max 30s)
          </p>

          {/* Animated Microphone Status Ring */}
          <div className="relative mt-7 mb-5 flex items-center justify-center">
            {phase === 'recording' && (
              <motion.span
                aria-hidden="true"
                initial={{ scale: 0.9, opacity: 0.65 }}
                animate={{ scale: 1.6, opacity: 0 }}
                transition={{ duration: 1.2, repeat: Infinity, ease: 'easeOut' }}
                className="absolute w-24 h-24 rounded-full border-2 border-rose-500/60"
              />
            )}
            <div
              className={`relative z-10 w-24 h-24 rounded-full flex items-center justify-center transition-colors ${
                phase === 'recording'
                  ? 'bg-rose-600 text-white shadow-lg shadow-rose-900/20'
                  : phase === 'processing'
                  ? 'bg-[#d3ead8] text-[#1f6b3a] border border-[#1f6b3a]/40'
                  : 'bg-[#d3ead8] text-[#1f6b3a] border border-[#1f6b3a]/30'
              }`}
            >
              {phase === 'recording' ? (
                <Mic className="w-9 h-9 animate-pulse" />
              ) : phase === 'processing' ? (
                <Loader2 className="w-9 h-9 animate-spin" />
              ) : (
                <Mic className="w-9 h-9" />
              )}
            </div>
          </div>

          {/* Live Recording Indicator / Waveform */}
          <div
            className="h-12 flex items-center justify-center gap-1.5"
            aria-hidden="true"
          >
            {BAR_HEIGHTS.map((h, idx) => {
              const active = phase === 'recording';
              return (
                <motion.span
                  key={idx}
                  className={`w-1 rounded-full ${
                    active ? 'bg-rose-500' : phase === 'processing' ? 'bg-[#1f6b3a]' : 'bg-[#b4d4bd]'
                  }`}
                  animate={
                    active
                      ? {
                          height: [Math.max(8, h * 0.3), h, Math.max(8, h * 0.4)],
                        }
                      : phase === 'processing'
                      ? { height: [8, 22, 8] }
                      : { height: 8 }
                  }
                  transition={
                    active || phase === 'processing'
                      ? {
                          duration: active ? 0.65 + (idx % 3) * 0.12 : 0.9,
                          repeat: Infinity,
                          ease: 'easeInOut',
                          delay: idx * 0.04,
                        }
                      : { duration: 0.2 }
                  }
                />
              );
            })}
          </div>

          <p className="mt-2 text-sm font-medium text-[#123d22]" role="status" aria-live="polite">
            {phase === 'idle' && 'Ready to record or upload a short audio clip'}
            {phase === 'recording' && (
              <span className="inline-flex items-center gap-2 text-rose-700">
                <span className="w-2 h-2 rounded-full bg-rose-600 animate-pulse" />
                Recording · {String(elapsedSec).padStart(2, '0')}s / {MAX_RECORDING_SECONDS}s
              </span>
            )}
            {phase === 'processing' && 'Transcribing audio with Saaras v4...'}
          </p>

          {/* Action Controls: Start Recording / Stop Recording / Upload Audio */}
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => void handleStartRecording()}
              disabled={phase !== 'idle'}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#1f6b3a] hover:bg-[#123d22] disabled:opacity-45 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shadow-sm shadow-[#0f3a20]/15"
            >
              <Mic className="w-4 h-4 shrink-0" />
              <span>Start Recording</span>
            </button>

            <button
              type="button"
              onClick={handleStopRecording}
              disabled={phase !== 'recording'}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Square className="w-3.5 h-3.5 fill-current shrink-0" />
              <span>Stop Recording</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="audio/*,.wav,.mp3,.m4a,.ogg,.opus,.flac,.aac,.webm,.aiff,.amr,.wma"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
              aria-label="Upload audio file"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={phase !== 'idle'}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-[#eaf4ec] disabled:opacity-45 border border-[#b4d4bd] text-[#0f3a20] text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              <Upload className="w-4 h-4 shrink-0 text-[#1f6b3a]" />
              <span>Upload Audio</span>
            </button>
          </div>

          <p className="mt-3 text-[11px] text-[#588065]">
            Recordings stay strictly in memory for this request and are never stored permanently.
          </p>

          {/* Error Display */}
          {error && (
            <div
              role="alert"
              className="mt-5 w-full max-w-xl rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-left flex items-start gap-2.5 text-xs text-rose-800"
            >
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
              <div className="min-w-0 leading-relaxed">{error}</div>
            </div>
          )}

          {/* Latest Recognized Transcript */}
          {latestEntry && (
            <div className="mt-6 w-full max-w-xl rounded-2xl border border-[#b4d4bd] bg-[#f4faf5] p-5 text-left space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="text-xs font-medium text-[#1f6b3a]">
                  Latest Transcript · {getLanguageDisplay(latestEntry.detectedLanguage || latestEntry.requestedLanguage)}
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy(latestEntry.id, latestEntry.transcript)}
                  className="inline-flex items-center gap-1 text-[11px] font-medium text-[#3d6a4b] hover:text-[#0f3a20] cursor-pointer"
                >
                  {copiedId === latestEntry.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#1f6b3a]" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>

              <p
                lang={latestEntry.detectedLanguage || latestEntry.requestedLanguage}
                className="text-base sm:text-lg font-medium text-[#0f3a20] leading-relaxed whitespace-pre-wrap break-words"
              >
                {latestEntry.transcript || '(Empty transcript returned)'}
              </p>

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-2 border-t border-[#d4e7d9] text-[11px] font-mono text-[#588065]">
                <span>model: {latestEntry.model}</span>
                <span>mode: {latestEntry.mode}</span>
                {latestEntry.languageProbability !== undefined && (
                  <span>confidence: {(latestEntry.languageProbability * 100).toFixed(0)}%</span>
                )}
                {latestEntry.requestId && (
                  <span className="truncate max-w-full">req: {latestEntry.requestId}</span>
                )}
              </div>
            </div>
          )}
        </section>

        {/* Backend Status Panel */}
        <aside className="xl:col-span-4 space-y-4">
          <div className="glass-panel rounded-2xl p-5 space-y-4">
            <div className="flex items-start gap-2.5">
              <Server className="w-4 h-4 text-[#1f6b3a] mt-0.5 shrink-0" />
              <div>
                <h2 className="text-sm font-semibold text-[#0f3a20]">
                  Sarvam Integration Status
                </h2>
                <p className="text-xs text-[#3d6a4b] mt-0.5">
                  Server-side proxy routes — zero keys in browser
                </p>
              </div>
            </div>

            <dl className="divide-y divide-[#dcebe0] text-xs">
              <div className="py-2.5 flex items-center justify-between gap-2">
                <dt className="text-[#3d6a4b]">STT Engine</dt>
                <dd className="font-mono font-semibold text-[#1f6b3a]">saaras:v4 (Live)</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <dt className="text-[#3d6a4b]">STT Route</dt>
                <dd className="font-mono text-[#123d22]">/api/voice/transcribe</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <dt className="text-[#3d6a4b]">Mode</dt>
                <dd className="font-mono text-[#123d22]">transcribe</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <dt className="text-[#3d6a4b]">AI Reasoning</dt>
                <dd className="font-mono text-[#588065]">105B (Pending)</dd>
              </div>
              <div className="py-2.5 flex items-center justify-between gap-2">
                <dt className="text-[#3d6a4b]">TTS Synthesis</dt>
                <dd className="font-mono text-[#588065]">Bulbul v4 (Pending)</dd>
              </div>
            </dl>
          </div>
        </aside>
      </div>

      {/* Session Transcript History (in-memory only) */}
      <section className="glass-panel rounded-2xl p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3 mb-4">
          <h2 className="text-base font-semibold text-[#0f3a20]">
            Session Transcripts
          </h2>
          <div className="flex items-center gap-3">
            <span className="text-xs text-[#588065]">
              {entries.length} result{entries.length === 1 ? '' : 's'}
            </span>
            {entries.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setEntries([]);
                  setLatestEntry(null);
                }}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#3d6a4b] hover:text-rose-700 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Clear</span>
              </button>
            )}
          </div>
        </div>

        {entries.length === 0 ? (
          <p className="py-8 text-center text-sm text-[#3d6a4b]">
            No transcriptions yet. Record or upload a short Telugu, English, or Hindi audio clip above.
          </p>
        ) : (
          <div className="divide-y divide-[#dcebe0]">
            {entries.map((entry) => (
              <div key={entry.id} className="py-4 first:pt-1 last:pb-1 space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#588065]">
                  <span>
                    {getLanguageDisplay(entry.detectedLanguage || entry.requestedLanguage)} ·{' '}
                    {entry.source === 'microphone' ? 'Mic' : entry.filename} · {entry.timestamp}
                  </span>
                  {entry.requestId && (
                    <span className="font-mono text-[11px]">{entry.requestId}</span>
                  )}
                </div>
                <p
                  lang={entry.detectedLanguage || entry.requestedLanguage}
                  className="text-sm font-medium text-[#0f3a20] leading-relaxed whitespace-pre-wrap break-words"
                >
                  {entry.transcript || '(Empty transcript)'}
                </p>
              </div>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
