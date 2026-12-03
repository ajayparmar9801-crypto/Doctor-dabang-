import {
  callGeminiGenerateContent,
  extractGeminiError,
  extractGeminiResponseText,
  runGeminiWithFallback,
} from '../_lib/gemini.js';
import { getLanguageName, readJsonBody, sendJson } from '../_lib/http.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const { audioBase64, mimeType = 'audio/webm', language = 'gu' } = body;

    if (!audioBase64 || typeof audioBase64 !== 'string') {
      sendJson(res, 400, { error: 'Audio data is required.' });
      return;
    }

    const langName = getLanguageName(language);
    const data = await runGeminiWithFallback(() =>
      callGeminiGenerateContent(
        'gemini-3.5-transcribe',
        {
          contents: [
            {
              role: 'user',
              parts: [
                {
                  inlineData: {
                    mimeType,
                    data: audioBase64,
                  },
                },
                {
                  text: `Transcribe the spoken emergency message accurately. Preferred language context: ${langName}. Return only the transcribed text without extra commentary.`,
                },
              ],
            },
          ],
        },
        12000
      )
    );

    const transcript = extractGeminiResponseText(data);
    sendJson(res, 200, { transcript });
  } catch (err) {
    const parsed = extractGeminiError(err);
    sendJson(res, parsed.status, { error: parsed.message });
  }
}
