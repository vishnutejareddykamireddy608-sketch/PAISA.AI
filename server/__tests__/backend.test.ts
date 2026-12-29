import assert from 'node:assert/strict';
import test from 'node:test';
import { serverEnv } from '../config/env.ts';
import { AppError } from '../middleware/errorHandler.ts';
import {
  validateChatBody,
  validateConversationBody,
  validateSpeakBody,
  validateTranscribeBody,
} from '../middleware/validate.ts';
import {
  detectLanguageFromText,
  generateFinancialReplyWithSarvam105B,
} from '../services/aiReasoningService.ts';
import { verifyAccessToken } from '../services/authService.ts';
import {
  computeBackendFinancialSummary,
  computeGoalProgressSummary,
  computeTopExpenseCategories,
} from '../services/financialCalculationService.ts';
import {
  getUserSavingsGoals,
  getUserTransactions,
} from '../services/financialDataService.ts';
import {
  ALLOWED_FINANCIAL_TOOL_NAMES,
  FINANCIAL_TOOL_DEFINITIONS,
  executeFinancialTool,
  type FinancialDataProvider,
} from '../services/financialToolsService.ts';
import { assertSarvamReady, sendSarvamRequest } from '../services/sarvamClient.ts';
import {
  MAX_AUDIO_FILE_BYTES,
  parseWavDurationSeconds,
  transcribeWithSaarasV4,
  validateAudioUpload,
} from '../services/speechRecognitionService.ts';
import { synthesizeWithBulbulV4Flash } from '../services/speechSynthesisService.ts';

function buildSyntheticWav(durationSeconds: number, sampleRate = 16000): Buffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const dataSize = Math.round(durationSeconds * byteRate);
  const buffer = Buffer.alloc(44 + Math.min(dataSize, 64)); // header holds declared dataSize for unit testing
  buffer.write('RIFF', 0, 'ascii');
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8, 'ascii');
  buffer.write('fmt ', 12, 'ascii');
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(byteRate, 28);
  buffer.writeUInt16LE(numChannels * (bitsPerSample / 8), 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write('data', 36, 'ascii');
  buffer.writeUInt32LE(dataSize, 40);
  return buffer;
}

const TEST_TRANSACTIONS = [
  {
    id: 'tx-1',
    userId: 'user-a',
    date: '2026-12-01',
    merchant: 'Internship Stipend',
    note: 'SECRET_NOTE_DO_NOT_EXPOSE',
    category: 'Salary',
    type: 'income' as const,
    amount: 60000,
    paymentMethod: 'Net Banking',
  },
  {
    id: 'tx-2',
    userId: 'user-a',
    date: '2026-12-02',
    merchant: 'PG Rent',
    note: 'PRIVATE_ADDRESS',
    category: 'Rent & Housing',
    type: 'expense' as const,
    amount: 15000,
    paymentMethod: 'UPI',
  },
  {
    id: 'tx-3',
    userId: 'user-a',
    date: '2026-12-05',
    merchant: 'Zomato',
    note: 'Dinner note',
    category: 'Food & Dining',
    type: 'expense' as const,
    amount: 3000,
    paymentMethod: 'UPI',
  },
  {
    id: 'tx-4',
    userId: 'user-a',
    date: '2026-12-06',
    merchant: 'Zerodha SIP',
    note: 'Equity index',
    category: 'Investments',
    type: 'expense' as const,
    amount: 10000,
    paymentMethod: 'Net Banking',
  },
  {
    id: 'tx-5',
    userId: 'user-a',
    date: '2026-11-05',
    merchant: 'PG Rent',
    note: '',
    category: 'Rent & Housing',
    type: 'expense' as const,
    amount: 12000,
    paymentMethod: 'UPI',
  },
];

const TEST_DATA_PROVIDER: FinancialDataProvider = {
  getTransactions: async (uid) => TEST_TRANSACTIONS.filter((t) => t.userId === uid),
  getSavingsGoals: async (uid) =>
    uid === 'user-a'
      ? [
          {
            id: 'g1',
            userId: 'user-a',
            name: 'Emergency Fund',
            category: 'Emergency',
            targetAmount: 100000,
            currentAmount: 50000,
            deadline: '2027-06-01',
            monthlyTarget: 10000,
          },
        ]
      : [],
};

test('parseWavDurationSeconds calculates WAV length and ignores non-WAV buffers', () => {
  const wav5s = buildSyntheticWav(5);
  assert.equal(Math.round(parseWavDurationSeconds(wav5s) ?? -1), 5);
  assert.equal(parseWavDurationSeconds(Buffer.from('not-a-wav')), null);
});

test('validateAudioUpload rejects empty, oversized, unsupported, long, and invalid-language uploads', () => {
  assert.throws(
    () =>
      validateAudioUpload({
        buffer: Buffer.alloc(0),
        filename: 'empty.wav',
        mimeType: 'audio/wav',
      }),
    (err: unknown) => err instanceof AppError && err.code === 'MISSING_AUDIO_FILE'
  );

  assert.throws(
    () =>
      validateAudioUpload({
        buffer: Buffer.alloc(MAX_AUDIO_FILE_BYTES + 1),
        filename: 'huge.wav',
        mimeType: 'audio/wav',
      }),
    (err: unknown) => err instanceof AppError && err.code === 'AUDIO_TOO_LARGE'
  );

  assert.throws(
    () =>
      validateAudioUpload({
        buffer: Buffer.from('hello'),
        filename: 'notes.txt',
        mimeType: 'text/plain',
      }),
    (err: unknown) => err instanceof AppError && err.code === 'INVALID_MIME_TYPE'
  );

  assert.throws(
    () =>
      validateAudioUpload({
        buffer: buildSyntheticWav(35),
        filename: 'long.wav',
        mimeType: 'audio/wav',
        language: 'te-IN',
      }),
    (err: unknown) => err instanceof AppError && err.code === 'AUDIO_TOO_LONG'
  );

  assert.throws(
    () =>
      validateAudioUpload({
        buffer: Buffer.from('fake-webm-bytes'),
        filename: 'long.webm',
        mimeType: 'audio/webm',
        durationSec: 42,
      }),
    (err: unknown) => err instanceof AppError && err.code === 'AUDIO_TOO_LONG'
  );

  assert.throws(
    () =>
      validateAudioUpload({
        buffer: buildSyntheticWav(4),
        filename: 'short.wav',
        mimeType: 'audio/wav',
        language: 'fr-FR' as never,
      }),
    (err: unknown) => err instanceof AppError && err.code === 'INVALID_LANGUAGE'
  );
});

test('transcribeWithSaarasV4 sends official multipart request and preserves Telugu script', async () => {
  const originalKey = serverEnv.sarvam.apiKey;
  const originalFetch = globalThis.fetch;
  const captured: {
    url: string;
    headers: Record<string, string>;
    body: unknown;
  } = { url: '', headers: {}, body: null };

  serverEnv.sarvam.apiKey = 'test-key-not-real';
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    captured.url = String(url);
    captured.headers = (init?.headers ?? {}) as Record<string, string>;
    captured.body = init?.body ?? null;
    return new Response(
      JSON.stringify({
        request_id: 'req-saaras-telugu-001',
        transcript: 'ఈ నెల నా ఖర్చు ఎంత?',
        language_code: 'te-IN',
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    const result = await transcribeWithSaarasV4({
      buffer: buildSyntheticWav(3),
      filename: 'telugu_sample.wav',
      mimeType: 'audio/wav',
      language: 'te-IN',
    });

    assert.equal(captured.url, 'https://api.sarvam.ai/speech-to-text');
    assert.equal(captured.headers['api-subscription-key'], 'test-key-not-real');
    assert.ok(captured.body instanceof FormData);
    assert.equal(captured.body.get('model'), 'saaras:v4');
    assert.equal(captured.body.get('mode'), 'transcribe');
    assert.equal(captured.body.get('language_code'), 'te-IN');
    assert.equal(result.transcript, 'ఈ నెల నా ఖర్చు ఎంత?');
    assert.equal(result.detectedLanguage, 'te-IN');
    assert.equal(result.requestId, 'req-saaras-telugu-001');
    assert.equal(result.model, 'saaras:v4');
  } finally {
    serverEnv.sarvam.apiKey = originalKey;
    globalThis.fetch = originalFetch;
  }
});

test('detectLanguageFromText recognizes Telugu, Hindi, and English scripts', () => {
  assert.equal(detectLanguageFromText('ఈ నెల నేను ఎంత డబ్బు సేవ్ చేశాను?'), 'te-IN');
  assert.equal(detectLanguageFromText('इस महीने मेरी बचत कितनी है?'), 'hi-IN');
  assert.equal(detectLanguageFromText('Where did I spend most of my money?'), 'en-IN');
});

test('all 7 financial tools are allowlisted, compute accurate outputs, and block forbidden args', async () => {
  assert.equal(FINANCIAL_TOOL_DEFINITIONS.length, 7);
  for (const def of FINANCIAL_TOOL_DEFINITIONS) {
    assert.ok(ALLOWED_FINANCIAL_TOOL_NAMES.has(def.function.name));
  }

  // Model-supplied userId is denied
  const spoofed = await executeFinancialTool({
    name: 'get_monthly_savings',
    rawArguments: JSON.stringify({ userId: 'victim-user' }),
    userId: 'user-a',
    dataProvider: TEST_DATA_PROVIDER,
  });
  assert.equal(spoofed.summary.status, 'denied');

  // Unknown tool is denied
  const unknown = await executeFinancialTool({
    name: 'run_sql_query',
    rawArguments: '{"query":"SELECT * FROM users"}',
    userId: 'user-a',
    dataProvider: TEST_DATA_PROVIDER,
  });
  assert.equal(unknown.summary.status, 'denied');

  // Invalid JSON args rejected
  const badJson = await executeFinancialTool({
    name: 'get_monthly_expenses',
    rawArguments: '{broken',
    userId: 'user-a',
    dataProvider: TEST_DATA_PROVIDER,
  });
  assert.equal(badJson.summary.status, 'invalid_args');

  // Unauthenticated caller returns unavailable (no invented figures)
  const unauth = await executeFinancialTool({
    name: 'get_monthly_savings',
    rawArguments: '{}',
    dataProvider: TEST_DATA_PROVIDER,
  });
  assert.equal(unauth.summary.status, 'unavailable');
  assert.equal(unauth.output.available, false);

  // Real calculations on all 7 tools using injected test provider
  const savings = await executeFinancialTool({
    name: 'get_monthly_savings',
    rawArguments: JSON.stringify({ month: '2026-12' }),
    userId: 'user-a',
    dataProvider: TEST_DATA_PROVIDER,
  });
  assert.equal(savings.summary.status, 'ok');
  assert.equal(savings.output.monthSavings, 42000);
  assert.equal(savings.output.savingsRatePct, 70);

  const expenses = await executeFinancialTool({
    name: 'get_monthly_expenses',
    rawArguments: JSON.stringify({ month: '2026-12' }),
    userId: 'user-a',
    dataProvider: TEST_DATA_PROVIDER,
  });
  assert.equal(expenses.output.livingExpenses, 18000);
  assert.equal(expenses.output.investments, 10000);

  const byCat = await executeFinancialTool({
    name: 'get_spending_by_category',
    rawArguments: JSON.stringify({ month: '2026-12', category: 'Food' }),
    userId: 'user-a',
    dataProvider: TEST_DATA_PROVIDER,
  });
  assert.equal((byCat.output.categories as Array<{ amount: number }>)[0].amount, 3000);

  const recent = await executeFinancialTool({
    name: 'get_recent_transactions',
    rawArguments: JSON.stringify({ limit: 2 }),
    userId: 'user-a',
    dataProvider: TEST_DATA_PROVIDER,
  });
  const txList = recent.output.transactions as Array<Record<string, unknown>>;
  assert.equal(txList.length, 2);
  assert.equal('note' in txList[0], false); // private notes stripped
  assert.equal('userId' in txList[0], false);

  const goals = await executeFinancialTool({
    name: 'get_savings_goals',
    rawArguments: '{}',
    userId: 'user-a',
    dataProvider: TEST_DATA_PROVIDER,
  });
  assert.equal((goals.output.goals as Array<{ percent: number }>)[0].percent, 50);

  const budget = await executeFinancialTool({
    name: 'get_budget_status',
    rawArguments: JSON.stringify({ month: '2026-12', monthlyBudgetLimit: 20000 }),
    userId: 'user-a',
    dataProvider: TEST_DATA_PROVIDER,
  });
  assert.equal(budget.output.utilizationPct, 90);
  assert.equal(budget.output.status, 'within_budget');

  const compare = await executeFinancialTool({
    name: 'compare_monthly_spending',
    rawArguments: JSON.stringify({ currentMonth: '2026-12', previousMonth: '2026-11' }),
    userId: 'user-a',
    dataProvider: TEST_DATA_PROVIDER,
  });
  assert.equal(compare.output.expenseDelta, 6000);
  assert.equal(compare.output.expenseDeltaPct, 50);
});

test('generateFinancialReplyWithSarvam105B executes multi-step tool loop and preserves Telugu continuity', async () => {
  const originalKey = serverEnv.sarvam.apiKey;
  const originalFetch = globalThis.fetch;
  const calls: Array<{ url: string; body: Record<string, unknown> }> = [];

  serverEnv.sarvam.apiKey = 'test-key-not-real';
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    const parsedBody = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    calls.push({ url: String(url), body: parsedBody });

    if (calls.length === 1) {
      return new Response(
        JSON.stringify({
          id: 'chatcmpl-1',
          choices: [
            {
              message: {
                role: 'assistant',
                content: null,
                tool_calls: [
                  {
                    id: 'call_savings_1',
                    type: 'function',
                    function: {
                      name: 'get_monthly_savings',
                      arguments: JSON.stringify({ month: '2026-12' }),
                    },
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(
      JSON.stringify({
        id: 'chatcmpl-2',
        choices: [
          {
            message: {
              role: 'assistant',
              content: 'ఈ నెల మీరు ₹42,000 సేవ్ చేశారు. మీ పొదుపు రేటు 70%.',
            },
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    const result = await generateFinancialReplyWithSarvam105B(
      {
        message: 'ఈ నెల నేను ఎంత డబ్బు సేవ్ చేశాను?',
        conversationId: 'conv_test_te_1',
      },
      { userId: 'user-a', dataProvider: TEST_DATA_PROVIDER }
    );

    assert.equal(calls.length, 2);
    assert.equal(calls[0].url, 'https://api.sarvam.ai/v2/chat/completions');
    assert.equal(calls[0].body.model, 'sarvam-105b-conversations');
    const secondMessages = calls[1].body.messages as Array<Record<string, unknown>>;
    const toolMsg = secondMessages.find((m) => m.role === 'tool');
    assert.ok(toolMsg);
    assert.equal(toolMsg.tool_call_id, 'call_savings_1');
    assert.ok(String(toolMsg.content).includes('42000'));
    assert.equal(result.detectedLanguage, 'te-IN');
    assert.equal(result.usedFinancialContext, true);
    assert.equal(result.toolsExecuted[0].name, 'get_monthly_savings');
    assert.equal(result.toolsExecuted[0].status, 'ok');
    assert.ok(result.reply.includes('₹42,000'));

    // Cross-user access to the same conversationId is blocked
    await assert.rejects(
      () =>
        generateFinancialReplyWithSarvam105B(
          { message: 'Hello', conversationId: 'conv_test_te_1' },
          { userId: 'user-b', dataProvider: TEST_DATA_PROVIDER }
        ),
      (err: unknown) => err instanceof AppError && err.code === 'CONVERSATION_ACCESS_DENIED'
    );
  } finally {
    serverEnv.sarvam.apiKey = originalKey;
    globalThis.fetch = originalFetch;
  }
});

test('sendSarvamRequest maps Sarvam HTTP errors cleanly without fake fallbacks', async () => {
  const originalKey = serverEnv.sarvam.apiKey;
  const originalFetch = globalThis.fetch;
  serverEnv.sarvam.apiKey = 'test-key-not-real';

  const cases: Array<{ status: number; body: unknown; expectedCode: string }> = [
    { status: 401, body: { error: { code: 'invalid_api_key_error', message: 'Invalid key' } }, expectedCode: 'SARVAM_INVALID_API_KEY' },
    { status: 402, body: { error: { code: 'insufficient_quota_error', message: 'No credits' } }, expectedCode: 'SARVAM_INSUFFICIENT_CREDITS' },
    { status: 422, body: { error: { message: 'Audio duration exceeds 30 seconds' } }, expectedCode: 'SARVAM_AUDIO_TOO_LONG' },
    { status: 422, body: { error: { message: 'Unsupported audio format' } }, expectedCode: 'SARVAM_UNSUPPORTED_AUDIO' },
    { status: 429, body: { error: { code: 'rate_limit_exceeded_error', message: 'Slow down' } }, expectedCode: 'SARVAM_RATE_LIMITED' },
    { status: 500, body: { error: { message: 'Internal failure' } }, expectedCode: 'SARVAM_SERVER_ERROR' },
  ];

  try {
    for (const c of cases) {
      globalThis.fetch = (async () =>
        new Response(JSON.stringify(c.body), {
          status: c.status,
          headers: { 'Content-Type': 'application/json' },
        })) as typeof fetch;

      await assert.rejects(
        () =>
          sendSarvamRequest({
            path: '/speech-to-text',
            method: 'POST',
            body: {},
            modelLabel: 'Saaras v4',
            pathEnvVar: 'SARVAM_STT_PATH',
          }),
        (err: unknown) => err instanceof AppError && err.code === c.expectedCode
      );
    }

    globalThis.fetch = (async () => {
      const abortErr = new Error('aborted');
      abortErr.name = 'AbortError';
      throw abortErr;
    }) as typeof fetch;

    await assert.rejects(
      () =>
        sendSarvamRequest({
          path: '/speech-to-text',
          method: 'POST',
          body: {},
          modelLabel: 'Saaras v4',
          pathEnvVar: 'SARVAM_STT_PATH',
        }),
      (err: unknown) => err instanceof AppError && err.code === 'SARVAM_TIMEOUT'
    );
  } finally {
    serverEnv.sarvam.apiKey = originalKey;
    globalThis.fetch = originalFetch;
  }
});

test('validateTranscribeBody, validateChatBody, validateSpeakBody, and validateConversationBody enforce constraints', () => {
  const valid = validateTranscribeBody({
    audioBase64: 'UklGRg==',
    mimeType: 'audio/wav; codecs=1',
    language: 'hi-IN',
  });
  assert.equal(valid.mimeType, 'audio/wav');

  const chat = validateChatBody({
    transcript: '  How much did I spend?  ',
    conversationId: 'conv_123',
  });
  assert.equal(chat.message, 'How much did I spend?');
  assert.equal(chat.conversationId, 'conv_123');

  const speak = validateSpeakBody({
    text: 'Your savings rate is 48%.',
    language: 'en-IN',
    speaker: 'anushka_1',
  });
  assert.equal(speak.speaker, 'anushka_1');

  assert.throws(
    () => validateConversationBody({ language: 'en-IN' }),
    (err: unknown) => err instanceof AppError && err.code === 'MISSING_INPUT'
  );
});

test('synthesizeWithBulbulV4Flash sends official MP3 TTS request and validates output', async () => {
  const originalKey = serverEnv.sarvam.apiKey;
  const originalFetch = globalThis.fetch;
  const captured: { url: string; body: Record<string, unknown>; key: string | null } = {
    url: '',
    body: {},
    key: null,
  };

  serverEnv.sarvam.apiKey = 'test-key-not-real';
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    captured.url = String(url);
    captured.body = JSON.parse(String(init?.body ?? '{}')) as Record<string, unknown>;
    const headers = new Headers(init?.headers);
    captured.key = headers.get('api-subscription-key');

    return new Response(
      JSON.stringify({
        request_id: 'tts_req_123',
        audios: ['SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4'],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    );
  }) as typeof fetch;

  try {
    const result = await synthesizeWithBulbulV4Flash({
      text: 'ఈ నెల మీరు ₹42,000 సేవ్ చేశారు.',
      language: 'te-IN',
    });

    assert.equal(captured.url, 'https://api.sarvam.ai/text-to-speech');
    assert.equal(captured.key, 'test-key-not-real');
    assert.equal(captured.body.model, 'bulbul:v4-flash');
    assert.equal(captured.body.language_code, 'te-IN');
    assert.equal(captured.body.output_audio_codec, 'mp3');
    assert.equal(captured.body.enable_preprocessing, true);
    assert.equal(captured.body.text, 'ఈ నెల మీరు ₹42,000 సేవ్ చేశారు.');
    assert.equal(result.codec, 'mp3');
    assert.equal(result.mimeType, 'audio/mpeg');
    assert.equal(result.model, 'bulbul:v4-flash');
    assert.equal(result.requestId, 'tts_req_123');
    assert.ok(result.audioBase64.length > 0);

    // Reject empty and oversized text
    await assert.rejects(
      () => synthesizeWithBulbulV4Flash({ text: '   ', language: 'en-IN' }),
      (err: unknown) => err instanceof AppError && err.code === 'INVALID_TEXT'
    );
    await assert.rejects(
      () => synthesizeWithBulbulV4Flash({ text: 'a'.repeat(2501), language: 'en-IN' }),
      (err: unknown) => err instanceof AppError && err.code === 'TEXT_TOO_LONG'
    );

    // Reject empty audios array from upstream
    globalThis.fetch = (async () =>
      new Response(JSON.stringify({ request_id: 'tts_empty', audios: [] }), {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      })) as typeof fetch;

    await assert.rejects(
      () => synthesizeWithBulbulV4Flash({ text: 'Hello', language: 'en-IN' }),
      (err: unknown) => err instanceof AppError && err.code === 'SARVAM_INVALID_RESPONSE'
    );
  } finally {
    serverEnv.sarvam.apiKey = originalKey;
    globalThis.fetch = originalFetch;
  }
});

test('Unconfigured Sarvam services fail transparently with 503', async () => {
  assert.throws(
    () => assertSarvamReady(null, 'Saaras v4', 'SARVAM_STT_PATH'),
    (err: unknown) => err instanceof AppError && err.statusCode === 503
  );

  await assert.rejects(
    () =>
      generateFinancialReplyWithSarvam105B({
        message: 'Hello',
        language: 'en-IN',
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 503
  );

  await assert.rejects(
    () =>
      synthesizeWithBulbulV4Flash({
        text: 'Hello',
        language: 'en-IN',
      }),
    (err: unknown) => err instanceof AppError && err.statusCode === 503
  );
});

test('auth and financial data boundaries fail closed when unconfigured', async () => {
  await assert.rejects(
    () => verifyAccessToken('fake-token'),
    (err: unknown) => err instanceof AppError && err.code === 'AUTH_NOT_CONFIGURED'
  );

  await assert.rejects(
    () => getUserTransactions(''),
    (err: unknown) => err instanceof AppError && err.code === 'USER_CONTEXT_REQUIRED'
  );

  await assert.rejects(
    () => getUserSavingsGoals('user-123'),
    (err: unknown) => err instanceof AppError && err.code === 'DATA_SOURCE_NOT_CONFIGURED'
  );
});

test('financialCalculationService computes accurate summary, categories, and goal progress', () => {
  const txns = [
    {
      id: '1',
      userId: 'u1',
      date: '2026-12-01',
      merchant: 'Salary',
      note: '',
      category: 'Salary',
      type: 'income' as const,
      amount: 60000,
      paymentMethod: 'Net Banking',
    },
    {
      id: '2',
      userId: 'u1',
      date: '2026-12-02',
      merchant: 'PG Rent',
      note: '',
      category: 'Rent & Housing',
      type: 'expense' as const,
      amount: 15000,
      paymentMethod: 'UPI',
    },
    {
      id: '3',
      userId: 'u1',
      date: '2026-12-05',
      merchant: 'Zerodha SIP',
      note: '',
      category: 'Investments',
      type: 'expense' as const,
      amount: 10000,
      paymentMethod: 'Net Banking',
    },
    {
      id: '4',
      userId: 'u1',
      date: '2026-11-05',
      merchant: 'PG Rent',
      note: '',
      category: 'Rent & Housing',
      type: 'expense' as const,
      amount: 12000,
      paymentMethod: 'UPI',
    },
  ];

  const summary = computeBackendFinancialSummary(txns, '2026-12');
  assert.equal(summary.monthIncome, 60000);
  assert.equal(summary.monthExpenses, 15000);
  assert.equal(summary.savingsRate, 75);

  const topCats = computeTopExpenseCategories(txns, '2026-12');
  assert.equal(topCats[0].category, 'Rent & Housing');

  const goalSummary = computeGoalProgressSummary([
    {
      id: 'g1',
      userId: 'u1',
      name: 'Emergency Fund',
      category: 'Emergency',
      targetAmount: 100000,
      currentAmount: 50000,
      deadline: '2027-06-01',
      monthlyTarget: 10000,
    },
  ]);
  assert.equal(goalSummary[0].percent, 50);
});
