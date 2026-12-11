# Haggle House 🏪

A mobile pawn-shop haggling game where **every customer is a Google Gemini AI agent** (Gemini models accessed through OpenRouter). Buy low, sell high, and don't get conned by the AI con artists.

Built for the Mesa School of Business AI Hackathon (Term 3): *Build a playable game with AI at its core.*

## How the AI works
- **Agent:** each customer is a Gemini agent that calls tools in a loop (`get_item_truth`, `get_customer_profile`, `evaluate_offer`, `search_knowledge`, `recall_player_history`) before calling `make_decision`.
- **RAG:** an appraisal and haggling guide searched with Gemini embeddings (`google/gemini-embedding-2`), plus a summary of the player's past haggles.
- **Adaptive difficulty:** a "Market Master" agent sets each day's difficulty from the player's performance. The engine clamps it so each day is harder than the last.
- **Reliability:** the game engine owns the truth (values, fakes, limits). Every AI decision is validated, and a built-in formula takes over if Gemini fails, is slow or is rate-limited.

## Run it locally
```bash
npm install
cp .env.example .env.local   # then add your OPENROUTER_API_KEY and GAME_SECRET
npm run dev
```
Open http://localhost:3000. Check the AI connection at http://localhost:3000/api/health.

## Docs
- `docs/M1_MVP_Document.md`: Milestone 1, the MVP document
- `docs/M2_Component_Map.md`: Milestone 2, the component map
- `LEARNING_NOTES.md`: every concept and decision explained

*Educational game. Fake in-game coins only, no real money.*
