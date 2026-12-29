import express from 'express';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const app = express();
app.use(express.json());
app.use(express.static('public'));

// 1. Connect Gemini (Google AI Studio)
const gemini = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

// Helper: Ask Gemini with fast retry & fallback
async function askGeminiSafe(prompt) {
  const modelsToTry = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'];
  for (const modelName of modelsToTry) {
    try {
      const res = await gemini.models.generateContent({
        model: modelName,
        contents: prompt,
      });
      if (res?.text) {
        return { text: res.text, modelUsed: modelName };
      }
    } catch (err) {
      console.log(`${modelName} busy/failed:`, err.status || err.message);
    }
  }

  const fallback = await askGroqSafe('openai/gpt-oss-20b', prompt);
  return { text: fallback, modelUsed: 'openai/gpt-oss-20b (Gemini busy fallback)' };
}

// Helper: Call Groq API directly via fetch
async function askGroqSafe(modelName, prompt) {
  const url = 'https://api.groq' + '.com/openai/v1/chat/completions';
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${process.env.GROQ_API_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: modelName,
      messages: [{ role: 'user', content: prompt }],
    }),
  });

  const rawText = await response.text();
  if (!response.ok) {
    throw new Error(`Groq error (${response.status}): ${rawText}`);
  }

  const data = JSON.parse(rawText);
  const text = data?.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error(`No response text returned from ${modelName}`);
  }
  return text;
}

// Helper: Fetch quick context from Wikipedia for grounding
async function getWikipediaContext(query) {
  try {
    const wikiHost = 'https://en.wikipedia' + '.org';
    const ghProfile = 'https://github' + '.com/ErickGith';
    const headers = { 'User-Agent': `EqualVoiceAI/0.1 (${ghProfile})` };

    const searchUrl = `${wikiHost}/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(query)}&format=json&origin=*`;
    const searchRes = await fetch(searchUrl, { headers });
    const searchData = await searchRes.json();
    const firstHit = searchData?.query?.search?.[0];
    if (!firstHit) return null;

    const summaryUrl = `${wikiHost}/api/rest_v1/page/summary/${encodeURIComponent(firstHit.title)}`;
    const summaryRes = await fetch(summaryUrl, { headers });
    const summaryData = await summaryRes.json();
    return {
      title: summaryData.title,
      extract: summaryData.extract,
      url: summaryData.content_urls?.desktop?.page,
    };
  } catch (err) {
    console.log('Wikipedia error:', err.message);
    return null;
  }
}

app.post('/api/ask', async (req, res) => {
  try {
    const { question } = req.body;
    if (!question || !question.trim()) {
      return res.status(400).json({ error: 'Please enter a question first!' });
    }

    const wiki = await getWikipediaContext(question);

    const styleRule = `Give a clear, accurate answer in under 100 words: start with one bold direct sentence, then 2-3 short bullet points with key facts. Combine the reference with your own verified knowledge.`;
    const groundedPrompt = wiki
      ? `${styleRule}\n\nQuestion: ${question}\nReference (${wiki.title}): ${wiki.extract}`
      : `${styleRule}\n\nQuestion: ${question}`;

    // Step 1: Both AIs answer independently at the same time
    const [geminiOut, groqAnswer] = await Promise.all([
      askGeminiSafe(groundedPrompt),
      askGroqSafe('openai/gpt-oss-120b', groundedPrompt),
    ]);

    // Step 2: Synthesize one unified response with a warm, natural tone + 3 follow-ups
    const synthesisPrompt = `You are the moderator of EqualVoice AI. Two different AI models answered the same user question.

User Question: "${question}"
${wiki ? `Wikipedia Reference (${wiki.title}): ${wiki.extract}\n` : ''}
--- AI 1 (${geminiOut.modelUsed}) ---
${geminiOut.text}

--- AI 2 (GPT-OSS-120B via Groq) ---
${groqAnswer}

Tone: Warm, conversational, clear, and naturally helpful—like a smart friend explaining things plainly. Avoid cheesy greetings, clichés, or emojis.

Task (under 140 words for the main sections):
1. **Answer:** one natural, direct opening sentence, followed by 2-3 crisp bullet points of key facts.
2. **Disagreement:** only real differences in facts or advice between Gemini and GPT-OSS-120B (not writing style). If none, write "None".
3. **Still unsure:** what the user should check or tell us (or "None").

Then, on a new line write exactly:
---SUGGESTIONS---
Followed by 3 short, plain-text follow-up questions the user might want to ask next (one per line, no numbers, no bullets, and no emojis).`;

    const finalOut = await askGeminiSafe(synthesisPrompt);
    const parts = finalOut.text.split('---SUGGESTIONS---');
    const combinedText = parts[0].trim();
    const suggestions = parts[1]
      ? parts[1]
          .trim()
          .split('\n')
          .map((line) => line.replace(/^[\d\.\)\-\*\s]+/, '').trim())
          .filter(Boolean)
          .slice(0, 3)
      : [];

    res.json({
      wiki,
      gemini: `**Model:** ${geminiOut.modelUsed}\n\n${geminiOut.text}`,
      gpt: `**Model:** openai/gpt-oss-120b\n\n${groqAnswer}`,
      combined: combinedText,
      suggestions,
    });
  } catch (error) {
    console.error('AI Error:', error);
    res.status(500).json({ error: error.message || 'Something went wrong talking to the AIs.' });
  }
});

app.listen(3000, () => {
  console.log('EqualVoice AI running at http://localhost:3000');
});

