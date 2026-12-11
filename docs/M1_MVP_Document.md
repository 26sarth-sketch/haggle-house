# Milestone 1: MVP document — Haggle House

**Mesa School of Business · PGP in Venture Building · AI Hackathon, Term 3**
**Theme:** Build a playable game with AI at its core
**Team:** Solo · **Submitted:** Fri 11 Dec 2026

---

## 1. What game you are making

**Haggle House** is a mobile pawn-shop haggling game. You inherit your late uncle's dusty pawn shop with 5,000 coins. Over 3 days you buy items from customers, sell them to other customers, and try to make a profit without getting conned. Every customer is an AI character who haggles with you, and some of them lie.

The game itself is deliberately simple: one item, one customer, one price slider at a time. The effort goes into making the AI customers smart.

### Game components (handbook checklist)

| # | Component | How Haggle House meets it | Needed? |
|---|---|---|---|
| 1 | Concept and theme | Strategy/mystery storyline: you inherit a failing pawn shop and must save it in 3 days while spotting con artists. | Must ✅ |
| 2 | Objective | End Day 3 with the highest profit you can, without buying fakes or going broke. | Must ✅ |
| 3 | Player mode | **Human vs AI**: you negotiate against AI sellers and AI buyers. | Must ✅ |
| 4 | Levels | 3 levels (days), each harder than the last. Day 1 has honest customers and obvious clues. Day 2 has smooth talkers and tighter budgets. Day 3 has con artists selling fakes and tough buyers. | Must ✅ |
| 5 | Lives | 3 strikes. You lose one for buying a fake or making a big loss on a deal. | Must ✅ |
| 6 | Scoring | Score = total profit (sell price minus buy price), plus bonuses for spotting fakes and closing deals quickly. | Must ✅ |
| 7 | Win and lose conditions | **Win:** finish Day 3 in profit. **Lose:** lose all 3 strikes, or your cash falls to zero. | Must ✅ |
| 8 | Replay or restart | Restart any time, replay from Day 1, and try to beat your best score (saved on the device). | Must ✅ |
| 9 | Mobile-friendly | Built for phones: a price slider and big buttons (Inspect, Offer, Pass, Sell). No typing needed. | Must ✅ |
| 10 | AI integration | AI customers are smart opponents, AI generates each day's customers and items, and AI adapts the difficulty to the player. | Must ✅ |
| 11 | Instructions | A welcome screen with the story, rules and controls. | Must ✅ |
| 12 | Timer | A "patience meter": each customer only tolerates a few offers before walking out. | Optional ✅ |
| 13 | Rewards and power-ups | A magnifying glass that reveals one free clue, earned by spotting fakes. | Optional ✅ |

### How one round plays

1. A customer walks in with an item and an asking price, for example "Gold watch, 2,000 coins."
2. You can **Inspect** the item to reveal clues (scratches, a wrong logo, missing papers).
3. You set a price on the slider and tap **Offer**. The customer accepts, makes a counter-offer, or walks out.
4. Items you buy go on your shelf. Later, AI buyers come in, and you haggle to sell at a higher price.
5. At the end of the day you see your profit, strikes and score.

---

## 2. Where AI is built into it

AI sits in three places in the game:

| Where | AI type (handbook) | What the player sees |
|---|---|---|
| **Every customer** (sellers and buyers) | Smart opponent | A character with a personality who haggles, makes counter-offers, gets impatient, and lies if they are a con artist. |
| **Start of each day** | Generated challenges | A new mix of customers, items and backstories created for that day. |
| **Between days** | Adaptive difficulty | If the player is doing well, more con artists appear and buyers get stingier. If the player is struggling, customers are a little more honest. |

### The AI architecture

- **Model:** Google Gemini, accessed through OpenRouter (the AI gateway Mesa provided) from a secure server-side function (a Vercel serverless API route). The API key is stored only in a server environment variable, never in the game's code that runs on the phone.
  - `google/gemini-3.6-flash`, a fast Gemini Flash model, for customer replies so the game feels responsive, with `google/gemini-3.5-flash-lite` as a backup model.
  - `google/gemini-embedding-2`, a Gemini embedding model, for RAG.
- **AI agent:** each customer is a Gemini agent that **reasons and calls tools in a loop** (Gemini function calling) before it replies. It does not just produce one text reply.
- **RAG (retrieval-augmented generation):** before deciding, the agent searches two small knowledge bases using Gemini embeddings:
  1. **Appraisal and haggling guide:** short notes on item prices, how to spot fakes, and negotiation tactics.
  2. **The player's past haggles:** for example "this player always opens at about 45% of the asking price" or "this player gives in when patience is low."

---

## 3. What it does

### The agent's tools

| Tool | What it does |
|---|---|
| `get_item_truth` | Returns the item's true value and whether it is fake. **The game code decides this, not Gemini**, so the game is always fair. |
| `get_customer_profile` | Returns the customer's budget, mood, patience and whether they are honest or a con artist. |
| `evaluate_offer` | Compares the player's offer with the item's value and the customer's limits. |
| `search_knowledge` (RAG) | Retrieves the most relevant appraisal tips and haggling tactics. |
| `recall_player_history` (RAG) | Retrieves how this player has haggled before. |
| `decide_counter` | Proposes accept, counter (with a price) or walk away. The game code checks this stays within the allowed limits. |

### The agent loop, step by step

1. **Trigger:** the player taps **Offer** (for example, 900 coins for the watch).
2. The agent receives the offer and the conversation so far.
3. It **calls tools**: it checks the item's truth and the customer profile, evaluates the offer, and retrieves tips and the player's habits (RAG).
4. It **reasons** about them, for example: "This player usually opens low and raises quickly. I'm a con artist, so I'll act offended and hold at 1,500."
5. It **decides** on accept, counter or walk away, and writes an in-character reply.
6. **Validation:** the game code checks the decision against the rules (no price below the customer's floor, no deal the player can't afford). Anything invalid is corrected.
7. **Output:** the customer's reply appears, the price and patience update, and the **"AI thinking" panel** shows the agent's reasoning in plain English.

### Reliability: the demo never breaks

If Gemini fails, is slow (over about 4 seconds) or hits a rate limit, the game switches to a **built-in fallback**: a simple counter-offer formula and pre-written customer lines. The player can keep playing, and the switch is recorded in the usage log.

### Usage logging and feedback

Every session is recorded: player name, day reached, score, the AI's decisions, response times and errors. A short feedback form appears at the end. This supports Milestones 3 and 4 (recording usage and fixing the issues players raise).

### Why AI genuinely makes this game better

- **Haggling and lying are language skills.** A fixed formula can produce a number, but it can't play a believable con artist, react to how you've been bargaining, or explain itself. A language model can.
- **It learns your habits.** RAG lets customers adapt to *you*, so the game stays challenging as you improve.
- **Every playthrough is different,** because the AI generates new customers and stories each day.
- **The game stays fair.** The game code controls the true values and the rules. Gemini controls the personality, the negotiation and the deception within those limits.

### Tech stack

Next.js (React) web app, deployed on Vercel with a live mobile-friendly link · Vercel serverless API route for the Gemini agent · Google Gemini via OpenRouter (function calling + embeddings) · a small database for usage logs · code on GitHub.

*Educational game using fake in-game coins only. No real money is involved.*
