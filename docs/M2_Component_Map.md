# Milestone 2: Component map — Haggle House

**What to submit:** a one-page, pen-and-paper diagram of every part of your system and how data flows from the trigger to the final output.

Copy the layout below onto **one A4 page in landscape**. Use boxes for components and arrows for data flow. Number the arrows 1–10 so the flow reads in order. Then photograph it clearly and upload it to Nexus.

Drawing tips: use a ruler. Use one pen colour for the main flow and a second colour (for example red) for the **fallback** path. Put the title at the top: "Haggle House: Component Map".

---

## The layout to copy

```
                       HAGGLE HOUSE: COMPONENT MAP
 ──────────────────────────────────────────────────────────────────────────

  [ PLAYER on phone ]
        │ 1. TRIGGER: taps "Offer 900"
        ▼
 ┌──────────────────────────────┐        ┌──────────────────────────┐
 │  FRONTEND (Next.js on phone) │        │  BROWSER STORAGE         │
 │  • Welcome screen + rules    │◄──────►│  • Best score            │
 │  • Shop screen: item, slider,│        │  • Player name           │
 │    Inspect / Offer / Pass    │        └──────────────────────────┘
 │  • "AI thinking" panel       │
 │  • Lives, score, day, cash   │
 └──────────────┬───────────────┘
                │ 2. sends offer + game state (HTTPS)
                ▼
 ┌──────────────────────────────┐        ┌──────────────────────────┐
 │  API ROUTE /api/customer     │        │  GAME ENGINE (rules)     │
 │  (Vercel serverless)         │◄──────►│  • True item value       │
 │  • Holds OPENROUTER key      │        │  • Fake or real?         │
 │    (secret, server only)     │        │  • Customer budget/floor │
 │  • Runs the agent loop       │        │  • Scoring, lives        │
 └──────┬──────────────┬────────┘        └──────────────────────────┘
        │ 3. prompt +  │ 8. if Gemini fails / slow (>4s) / rate limit
        │    tools     ▼
        │      ┌───────────────────────────┐
        │      │ FALLBACK (built-in)       │   (draw in RED)
        │      │ • Counter-offer formula   │
        │      │ • Pre-written lines       │
        │      └────────────┬──────────────┘
        ▼                   │
 ┌──────────────────────────────────────────────┐
 │  GEMINI AGENT via OpenRouter (Flash, tools)  │
 │                                              │
 │   4. THINK → CALL TOOL → READ RESULT → REPEAT│
 │                                              │
 │   Tools:                                     │
 │   • get_item_truth      • evaluate_offer     │
 │   • get_customer_profile• decide_counter     │
 │   • search_knowledge    • recall_player_     │
 │                           history            │
 └──────┬───────────────────────────────────────┘
        │ 5. RAG lookups
        ▼
 ┌──────────────────────────────────────────────┐
 │  RAG (Gemini embeddings)                     │
 │  question → embedding → find closest notes   │
 │  ┌────────────────────┐ ┌──────────────────┐ │
 │  │ Appraisal + haggle │ │ Player's past    │ │
 │  │ guide (~40 notes)  │ │ haggles          │ │
 │  └────────────────────┘ └──────────────────┘ │
 └──────────────────────────────────────────────┘
        │ 6. agent decides: accept / counter 1,500 / walk + reply + reasoning
        ▼
 ┌──────────────────────────────┐
 │  VALIDATOR (rule check)      │  price within limits? player can afford?
 │  fixes anything invalid      │  if invalid → use fallback value
 └──────────────┬───────────────┘
                │ 7. safe decision
                ├────────────────────────────►┌──────────────────────────┐
                │ 9. log it                    │ USAGE LOG DATABASE       │
                │                              │ • name, day, score       │
                │                              │ • AI decisions, errors   │
                │                              │ • response time          │
                │                              │ • feedback form answers  │
                ▼                              └──────────────────────────┘
  10. FINAL OUTPUT on phone:
      customer reply ("Ha! 1,500, final offer") + new price
      + patience meter + "AI thinking" panel + score/lives update

 ──────────────────────────────────────────────────────────────────────────
  ALSO: once per day (between days) the agent calls generate_day to create
  the next day's customers & items, and sets difficulty from the player's score.
```

---

## Labels to write next to each arrow (if space allows)

| # | Arrow | Data that flows |
|---|---|---|
| 1 | Player → Frontend | A tap: Offer / Inspect / Pass / Sell |
| 2 | Frontend → API route | The offer amount, item ID, customer ID, conversation so far |
| 3 | API route → Gemini | System prompt (customer personality) + the list of tools |
| 4 | Gemini ↔ tools | Tool calls and their results, repeated until the agent decides |
| 5 | Gemini → RAG | A search question → the top 3 matching notes |
| 6 | Gemini → Validator | Decision + price + in-character reply + reasoning |
| 7 | Validator → API route | The checked, safe decision |
| 8 | API route → Fallback | Used only when Gemini fails, is slow or hits a rate limit |
| 9 | API route → Log | One row per AI decision plus a session summary |
| 10 | API route → Phone | Reply, new price, patience, reasoning, score |

---

## Explain it to me

**What it does:** this map shows the whole journey of a single tap. You tap Offer, your phone sends it to a secure server function, the Gemini agent thinks and uses tools (including looking things up with RAG), a rule checker makes sure the answer is legal, and the reply comes back to your screen. Everything gets logged along the way.

**Why we built it this way:**
- **The key stays on the server,** so nobody can steal it from the phone.
- **The game engine owns the truth** (real values, fakes), so Gemini can't cheat or invent prices.
- **The validator and fallback** mean the demo still works even if Gemini goes down.

**Analogy:** the phone is the shop counter, the API route is the back office, Gemini is the clever salesperson, RAG is their notebook, the validator is the manager who checks every deal, and the fallback is the junior staff member who covers when the salesperson is out.
