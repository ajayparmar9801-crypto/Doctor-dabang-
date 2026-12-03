import {
  callGeminiGenerateContent,
  extractGeminiError,
  runGeminiWithFallback,
} from '../_lib/gemini.js';
import { readJsonBody, sendJson } from '../_lib/http.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const { text } = body;

    if (!text || !String(text).trim()) {
      sendJson(res, 400, { error: 'Text is required for speech generation.' });
      return;
    }

    const cleanText = String(text).replace(/[*#_`]/g, '').trim().slice(0, 1200);
    const data = await runGeminiWithFallback(() =>
      callGeminiGenerateContent(
        'gemini-3.8-flash-lite-tts',
        {
          contents: [
            {
              role: 'user',
              parts: [
                {
                  text: cleanText,
                  speechMetadata: {
                    style: 'Calm, reassuring, clear emergency physician giving first-aid guidance',
                  },
                },
              ],
            },
          ],
          generationConfig: {
            responseModalities: ['AUDIO'],
            speechConfig: {
              voiceConfig: {
                prebuiltVoiceConfig: { voiceName: 'Charon' },
              },
            },
          },
        },
        12000
      )
    );

    const base64Audio =
      data?.candidates?.[0]?.content?.parts?.[0]?.inlineData?.data;

    if (!base64Audio) {
      sendJson(res, 502, { error: 'Unable to synthesize speech audio.' });
      return;
    }

    sendJson(res, 200, { audioBase64: base64Audio, mimeType: 'audio/wav' });
  } catch (err) {
    const parsed = extractGeminiError(err);
    sendJson(res, parsed.status, { error: parsed.message });
  }
}
