# EqualVoice AI

Ask one question and get a combined answer from **Google Gemini** and **GPT-OSS-120B (Groq)**, grounded with **Wikipedia**.

## Features
- Independent answers from Google Gemini and GPT-OSS-120B (Groq)
- Wikipedia source lookup with clickable article link
- Synthesized final answer highlighting agreements, disagreements, and uncertainty
- Three clickable follow-up questions

## Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env` and add your API keys:
   ```bash
   cp .env.example .env
   ```
3. Start the server:
   ```bash
   npm start
   ```
4. Open `http://localhost:3000`.
