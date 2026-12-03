import {
  callGeminiGenerateContent,
  extractGeminiError,
  extractGeminiResponseText,
  runGeminiWithFallback,
} from '../_lib/gemini.js';
import { getLanguageName, readJsonBody, sendJson } from '../_lib/http.js';

function buildDoctorSystemInstruction(lang, medicalId, locationText) {
  const langName = getLanguageName(lang);
  const medLines = [];
  if (medicalId?.name) medLines.push(`Patient Name: ${medicalId.name}`);
  if (medicalId?.bloodGroup) medLines.push(`Blood Group: ${medicalId.bloodGroup}`);
  if (medicalId?.allergies) medLines.push(`Allergies / Conditions: ${medicalId.allergies}`);
  if (medicalId?.emergencyContact) medLines.push(`Emergency Contact: ${medicalId.emergencyContact}`);

  const medContext =
    medLines.length > 0
      ? `\n\nSaved Patient Medical ID on this device:\n${medLines.join('\n')}`
      : '';

  const gpsContext = locationText ? `\n\nCurrent GPS context: ${locationText}` : '';

  return [
    'You are Doctor Dubang, a calm, authoritative, compassionate emergency first-aid triage assistant.',
    `Always respond strictly in ${langName} unless the user explicitly writes in another language.`,
    'Keep responses concise, structured, and immediately actionable for someone in a stressful medical emergency:',
    '1. If symptoms sound life-threatening (chest pain, unconsciousness, severe bleeding, difficulty breathing, stroke signs, anaphylaxis), immediately remind them to call 108 (ambulance) or 112 (emergency) right away.',
    '2. Give 3 to 5 clear, numbered, step-by-step first-aid actions they can perform right now while waiting for medical help.',
    '3. Ask ONE brief, critical follow-up triage question at the end (for example: whether the person is conscious and breathing normally).',
    '4. Never invent prescriptions or dosages for controlled drugs, and keep formatting clean without markdown code blocks.',
    medContext,
    gpsContext,
  ].join('\n');
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed.' });
    return;
  }

  try {
    const body = await readJsonBody(req);
    const {
      message,
      history = [],
      language = 'gu',
      medicalId,
      locationText,
    } = body;

    if (!message || !String(message).trim()) {
      sendJson(res, 400, { error: 'Message is required.' });
      return;
    }

    const contents = [
      ...(Array.isArray(history) ? history.slice(-10) : []).map((item) => ({
        role: item?.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: String(item?.text || '') }],
      })),
      {
        role: 'user',
        parts: [{ text: String(message).trim() }],
      },
    ];

    const systemInstruction = buildDoctorSystemInstruction(
      language,
      medicalId,
      locationText
    );

    const data = await runGeminiWithFallback(
      () =>
        callGeminiGenerateContent(
          'gemini-4-hydrogen',
          {
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents,
            generationConfig: {
              thinkingConfig: { thinkingLevel: 'LOW' },
            },
          },
          8000
        ),
      () =>
        callGeminiGenerateContent(
          'gemini-3.1-flash-lite',
          {
            systemInstruction: { parts: [{ text: systemInstruction }] },
            contents,
          },
          10000
        )
    );

    const reply = extractGeminiResponseText(data);
    if (!reply) {
      sendJson(res, 502, { error: 'Empty response from Doctor Dubang AI.' });
      return;
    }

    sendJson(res, 200, { reply });
  } catch (err) {
    const parsed = extractGeminiError(err);
    sendJson(res, parsed.status, { error: parsed.message });
  }
}
