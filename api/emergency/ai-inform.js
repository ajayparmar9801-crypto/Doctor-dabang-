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
    const {
      language = 'gu',
      medicalId,
      location,
      symptomSummary,
      targetHospital,
    } = body;

    const langName = getLanguageName(language);
    const gpsUrl =
      typeof location?.lat === 'number' && typeof location?.lng === 'number'
        ? `https://www.google.com/maps?q=${location.lat.toFixed(6)},${location.lng.toFixed(6)}`
        : 'GPS not locked';

    const prompt = [
      'Compose an emergency hospital pre-arrival notification brief to help save a patient.',
      `Target Hospital/Health Center: ${targetHospital?.name || 'Nearest Emergency Hospital'} (${targetHospital?.address || ''})`,
      `Patient Name: ${medicalId?.name || 'Unknown Patient'}`,
      `Blood Group: ${medicalId?.bloodGroup || 'Unknown'}`,
      `Allergies / Chronic Conditions: ${medicalId?.allergies || 'None reported'}`,
      `Emergency Contact: ${medicalId?.emergencyContact || 'Not provided'}`,
      `Reported Emergency / Symptoms: ${symptomSummary || 'Urgent medical SOS triggered'}`,
      `Live GPS Link: ${gpsUrl}`,
      `Write the brief clearly in ${langName} (and include key clinical labels so ER/paramedic staff understand immediately). Keep it under 120 words, structured and urgent.`,
    ].join('\n');

    const responseSchema = {
      type: 'OBJECT',
      properties: {
        dispatchBrief: {
          type: 'STRING',
          description: 'Concise emergency pre-arrival hospital notification brief.',
        },
        urgencyLevel: {
          type: 'STRING',
          description: 'One of: critical, high, moderate',
        },
      },
      required: ['dispatchBrief', 'urgencyLevel'],
    };

    const data = await runGeminiWithFallback(
      () =>
        callGeminiGenerateContent(
          'gemini-4-hydrogen',
          {
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              thinkingConfig: { thinkingLevel: 'LOW' },
              responseMimeType: 'application/json',
              responseSchema,
            },
          },
          8000
        ),
      () =>
        callGeminiGenerateContent(
          'gemini-3.1-flash-lite',
          {
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
            generationConfig: {
              responseMimeType: 'application/json',
              responseSchema,
            },
          },
          10000
        )
    );

    const raw = extractGeminiResponseText(data) || '{}';
    let parsed = {};
    try {
      parsed = JSON.parse(raw);
    } catch {
      parsed = {};
    }

    const urgency =
      parsed.urgencyLevel === 'critical' ||
      parsed.urgencyLevel === 'high' ||
      parsed.urgencyLevel === 'moderate'
        ? parsed.urgencyLevel
        : 'critical';

    sendJson(res, 200, {
      dispatchBrief:
        parsed.dispatchBrief ||
        `EMERGENCY ALERT for ${targetHospital?.name || 'Hospital'}: ${symptomSummary || 'Urgent SOS'}. GPS: ${gpsUrl}`,
      urgencyLevel: urgency,
    });
  } catch (err) {
    const parsed = extractGeminiError(err);
    sendJson(res, parsed.status, { error: parsed.message });
  }
}
