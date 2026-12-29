# 💰 PAISA.AI

### Your Money. Your Language. Your AI.

**PAISA.AI** is an AI-powered personal finance assistant designed to make money management simpler, smarter, and more accessible through natural voice and text conversations.

Powered by **Sarvam AI**, PAISA.AI aims to help users understand their spending, track savings, monitor budgets, and manage financial goals in their preferred language.

---

## 🚀 Project Overview

Managing personal finances can be complicated. PAISA.AI aims to simplify this experience with an intelligent conversational assistant that allows users to interact with their financial information naturally.

Instead of navigating complicated financial dashboards, users can simply ask questions such as:

- How much did I save this month?
- Where did most of my money go?
- Show my recent expenses.
- How am I doing with my budget?
- Show my savings goals.

PAISA.AI is being developed with a focus on multilingual communication, voice interaction, and personalized financial insights.

---

## ✨ Key Features

### 🤖 AI-Powered Financial Assistant
- Natural conversational interaction.
- AI-powered question understanding.
- Financial function calling for retrieving relevant information.
- Multi-turn conversation support.

### 🎙️ Multilingual Voice Interaction
- Speech-to-text using Sarvam Saaras v4.
- AI reasoning using Sarvam 105B Conversations.
- Planned voice responses using Sarvam Bulbul v4 Flash.
- Telugu, Hindi, and English language support.

### 📊 Personal Finance Management
- Monthly savings insights.
- Expense tracking.
- Spending category analysis.
- Recent transaction summaries.
- Budget monitoring.
- Savings goal tracking.
- Monthly spending comparisons.

### 🔐 Privacy and Security
- Backend-based API integration.
- Secure API key handling.
- User-scoped financial data access.
- No fabricated financial balances or spending information.

---

## 🧠 AI Architecture

PAISA.AI uses Sarvam AI models for its conversational voice pipeline.

| AI Model | Purpose |
|---|---|
| Saaras v4 | Speech-to-Text |
| Sarvam 105B Conversations | AI reasoning and conversations |
| Bulbul v4 Flash | Text-to-Speech (planned integration) |

### Voice Assistant Workflow

```text
       USER VOICE INPUT
              |
              v
       SAARAS V4
       Speech-to-Text
              |
              v
       SARVAM 105B
       AI Intelligence
              |
              v
       FINANCIAL TOOLS
       Data Processing
              |
              v
       BULBUL V4 FLASH
       Text-to-Speech
              |
              v
       AI VOICE RESPONSE
```

---

## 🛠️ Technology Stack

**Frontend**
- React
- TypeScript
- Tailwind CSS

**Backend**
- Node.js
- TypeScript
- REST API

**Artificial Intelligence**
- Sarvam Saaras v4
- Sarvam 105B Conversations
- Sarvam Bulbul v4 Flash (planned)

**Development Tools**
- Google AI Studio
- Git & GitHub
- Sarvam AI API

---

## 📂 Project Structure

```text
PAISA.AI/
│
├── src/
│   ├── components/
│   │   ├── dashboard/
│   │   └── modals/
│   │
│   ├── services/
│   │   └── sarvamService.ts
│   │
│   └── ...
│
├── server/
│   ├── config/
│   ├── middleware/
│   ├── routes/
│   ├── services/
│   ├── types/
│   └── __tests__/
│
├── public/
│
├── package.json
│
└── README.md
```

---

## ⚙️ Current Development Status

| Component | Status |
|---|---|
| PAISA.AI interface | Implemented |
| Dashboard | Implemented |
| Saaras v4 integration | Working |
| Sarvam 105B integration | Working |
| AI function calling | Implemented |
| Bulbul v4 Flash | Pending integration |
| Authentication | Pending |
| Persistent financial database | Pending |

**Note:** Financial tools currently use a fail-closed approach because authentication and persistent database infrastructure have not yet been provisioned. Real user-specific financial data is not available until these components are connected.

---

## 🔒 Environment Configuration

The application requires a Sarvam API key configured securely on the backend.

Example environment configuration:

```env
SARVAM_API_KEY=your_sarvam_api_key
SARVAM_API_BASE_URL=https://api.sarvam.ai
SARVAM_STT_PATH=/speech-to-text
SARVAM_LLM_PATH=/v2/chat/completions
SARVAM_TTS_PATH=/text-to-speech
```

**Important:** Never commit your actual API key or `.env` file to GitHub. Use your hosting platform's secret manager or environment variables.

---

## 🎯 Future Roadmap

- [ ] Complete Bulbul v4 Flash voice output integration.
- [ ] Implement Firebase Authentication.
- [ ] Integrate Firestore for persistent financial records.
- [ ] Enable secure personalized financial insights.
- [ ] Improve multilingual voice conversations.
- [ ] Add interactive financial analytics.
- [ ] Enhance budgeting and savings goal management.
- [ ] Optimize the assistant for real-time conversations.

---

## 🌍 Vision

Our vision is to make personal finance management more accessible through conversational AI.

PAISA.AI aims to bring intelligent financial assistance closer to everyone, allowing people to understand and manage their money in the language they are most comfortable with.

---

## 👨‍💻 Project

**Project Name:** PAISA.AI  
**Category:** Artificial Intelligence | FinTech | Voice Assistant  
**AI Platform:** Sarvam AI  
**Development Status:** In Progress

---

### 💡 Your Money. Your Language. Your AI.

*Making personal finance conversations smarter, simpler, and more accessible.*
