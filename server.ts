import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI, Type } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  // Allow Capacitor APK / web clients to call API routes when hosted remotely
  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: Boolean(getGeminiClient()),
    });
  });

  app.post('/api/ai/assistant', async (req, res) => {
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'GEMINI_API_KEY tanımlı değil. Lütfen Settings > Secrets panelinden geçerli bir Gemini API anahtarı ekleyin.',
      });
      return;
    }

    const { prompt, context, history } = req.body || {};
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      res.status(400).json({ error: 'Lütfen bir mesaj veya istek yazın.' });
      return;
    }

    const todayStr = context?.today || new Date().toISOString().slice(0, 10);
    const currency = context?.currency || 'TRY';

    const systemInstruction = [
      'Sen KARBON adlı kişisel yaşam, görev, not ve finans yönetimi uygulamasının yerleşik yapay zeka asistanısın.',
      'Her zaman Türkçe, net, profesyonel, uygulanabilir ve kısa-öz yanıt ver.',
      `Bugünün tarihi: ${todayStr}. Para birimi: ${currency}.`,
      'Kullanıcının mevcut verileri aşağıda bağlam olarak verilmiştir. Analiz ve tavsiyelerini gerçek verilere göre yap.',
      'Eğer kullanıcı yeni görev, not veya gelir/gider kaydı oluşturmak istiyorsa (örneğin "yarın 14:00 e randevu ekle", "500 TL market harcaması yaz", "bunu not al"), bunları JSON içindeki tasks, notes veya transactions dizilerine yapılandırılmış olarak ekle. Kullanıcı sadece soru soruyorsa veya analiz istiyorsa bu dizileri boş bırak.',
      'Tarih formatı YYYY-MM-DD, saat formatı HH:mm olmalıdır. Sıklık once, daily veya weekly olabilir. İşlem tipi income veya expense olmalıdır.',
    ].join('\n');

    const contextSnapshot = JSON.stringify(
      {
        userName: context?.userName || 'Kullanıcı',
        tasks: (context?.tasks || []).slice(0, 40),
        notes: (context?.notes || []).slice(0, 25),
        financeSummary: context?.financeSummary || {},
        recentTransactions: (context?.recentTransactions || []).slice(0, 25),
        savingsGoals: (context?.savingsGoals || []).slice(0, 15),
      },
      null,
      0
    );

    const recentTurns = Array.isArray(history)
      ? history
          .slice(-6)
          .map((m: { role?: string; text?: string }) => `${m.role === 'user' ? 'Kullanıcı' : 'Asistan'}: ${m.text || ''}`)
          .join('\n')
      : '';

    const fullPrompt = [
      `Kullanıcı Verileri: ${contextSnapshot}`,
      recentTurns ? `Önceki Sohbet:\n${recentTurns}` : '',
      `Kullanıcı İsteği: ${prompt.trim()}`,
    ]
      .filter(Boolean)
      .join('\n\n');

    try {
      const response = await ai.models.generateContent({
        model: 'gemini-4-hydrogen',
        contents: fullPrompt,
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              reply: {
                type: Type.STRING,
                description: 'Kullanıcıya verilecek net, doğal Türkçe yanıt.',
              },
              tasks: {
                type: Type.ARRAY,
                description: 'Oluşturulması önerilen yeni görevler.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    date: { type: Type.STRING, description: 'YYYY-MM-DD' },
                    time: { type: Type.STRING, description: 'HH:mm' },
                    frequency: { type: Type.STRING, description: 'once | daily | weekly' },
                    description: { type: Type.STRING },
                  },
                  required: ['title', 'date', 'time', 'frequency'],
                },
              },
              notes: {
                type: Type.ARRAY,
                description: 'Oluşturulması önerilen yeni notlar.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    title: { type: Type.STRING },
                    content: { type: Type.STRING },
                    category: { type: Type.STRING },
                  },
                  required: ['title', 'content', 'category'],
                },
              },
              transactions: {
                type: Type.ARRAY,
                description: 'Oluşturulması önerilen gelir veya gider kayıtları.',
                items: {
                  type: Type.OBJECT,
                  properties: {
                    type: { type: Type.STRING, description: 'income | expense' },
                    amount: { type: Type.NUMBER },
                    title: { type: Type.STRING },
                    category: { type: Type.STRING },
                    date: { type: Type.STRING, description: 'YYYY-MM-DD' },
                  },
                  required: ['type', 'amount', 'title', 'category', 'date'],
                },
              },
            },
            required: ['reply', 'tasks', 'notes', 'transactions'],
          },
        },
      });

      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText);
      res.json({
        reply: typeof parsed.reply === 'string' ? parsed.reply : 'Yanıt oluşturuldu.',
        proposedActions: {
          tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
          notes: Array.isArray(parsed.notes) ? parsed.notes : [],
          transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [],
        },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Bilinmeyen sunucu hatası';
      const status = msg.includes('403') || msg.includes('PERMISSION_DENIED')
        ? 403
        : msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED')
          ? 429
          : 500;
      res.status(status).json({
        error:
          status === 403
            ? 'Gemini API anahtarı geçersiz veya yetkisiz. Lütfen Settings > Secrets panelinden kontrol edin.'
            : status === 429
              ? 'API kullanım kotası doldu. Lütfen kısa süre sonra tekrar deneyin.'
              : `Yapay zeka isteği başarısız oldu: ${msg}`,
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KARBON server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer();
