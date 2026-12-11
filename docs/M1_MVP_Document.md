# Milestone 1: MVP Document — Haggle House
**Mesa School of Business · PGP in Venture Building · AI Hackathon, Term 3**
**Student:** Sarth Raghuwanshi & Yogita  ·  **Theme:** Build a playable game with AI at its core  ·  **Date:** Fri 11 Dec 2026
**Live game (mobile):** https://haggle-house.vercel.app  ·  **Code:** GitHub — 26sarth-sketch/haggle-house

## 1. What game you are making
**Haggle House** is a mobile pawn-shop game. You inherit your uncle's struggling pawn shop with 5,000 coins and have **3 days to save it**. Each day has two parts:

- **Morning auction:** you bid on a mystery storage crate against three AI rival bidders on a countdown timer. Some crates hold treasure; some hold junk.
- **Shop hours:** AI customers come in to sell you items or buy from your shelf. You haggle using a price slider. Some customers are **con artists selling fakes**, so you inspect items for clues before you buy.

The game itself is deliberately simple: one item, one customer, one price at a time. The effort goes into making the **AI opponents smart**.

![Welcome](img/welcome.jpg) ![Auction](img/auction.jpg) ![Shop](img/shop.jpg)

### Game components (handbook checklist)
| # | Component | How Haggle House meets it | Needed |
|---|---|---|---|
| 1 | Concept and theme | Strategy and mystery: save a failing pawn shop in 3 days while spotting con artists. | Must ✅ |
| 2 | Objective | Finish Day 3 in profit with the highest score you can, without buying fakes. | Must ✅ |
| 3 | Player mode | Human vs AI: you negotiate against AI sellers and buyers, and bid against AI rivals. | Must ✅ |
| 4 | Levels | 3 days, each harder: more con artists (15% → 30% → 45%), less patient customers, higher asking prices and stingier buyers. There are also 5 shop levels (Junk Stall → Haggle Legend) that you earn with XP across replays. | Must ✅ |
| 5 | Lives | 3 lives (hearts). You lose one each time you buy a fake. | Must ✅ |
| 6 | Scoring | Score = profit + 150 for each con artist you turn away + 50 for each deal closed in 2 offers or fewer. | Must ✅ |
| 7 | Win and lose conditions | Win: finish Day 3 in profit. Lose: lose all 3 lives, or end in a loss. | Must ✅ |
| 8 | Replay or restart | Play again from Day 1. Your best score and shop level are saved on the device. | Must ✅ |
| 9 | Mobile-friendly | Built for phones: big tap buttons (Bid, Inspect, Offer, Pass), a price slider and +/− nudges. No typing needed. | Must ✅ |
| 10 | AI integration | Smart AI opponents, AI-generated daily challenges and adaptive difficulty (see sections 2 and 3). | Must ✅ |
| 11 | Instructions | A welcome screen with the story, rule tiles and the full rules and controls. | Must ✅ |
| 12 | Timer | A countdown in every auction round ("Going once… twice… SOLD!") and a patience meter for each customer. | Optional ✅ |
| 13 | Rewards and power-ups | Coins, XP and shop level-ups. Each new level gives extra starting cash (up to +1,000) and a better-looking shop. Crates you win reveal items with rarity frames (common to legendary). | Optional ✅ |

## 2. Where AI is built into it
AI runs in **three places** in the game, and each is a separate **AI agent**:
| Where in the game | AI agent | Handbook AI type | What the player experiences |
|---|---|---|---|
| Every customer in the shop | Customer Agent | Smart opponent | A character with a personality who haggles, counter-offers, loses patience and lies if they are a con artist. |
| Every morning auction | Auctioneer Agent | Smart opponent + generated challenge | Decides how high each rival will secretly go, based on what's really in the crate and how you usually bid, and writes the auctioneer's hype line. |
| The start of each day | Market Master (planner) Agent | Generated challenges + adaptive difficulty | Builds the day's customers, items and con-artist mix. If you're doing well, it makes the day harder; if you're struggling, it eases off. |

The painted background scenes were also made with Google's Gemini image model.

### Technology

- **Model:** Google **Gemini**, called through OpenRouter (the AI gateway Mesa provided):
  `google/gemini-3.6-flash` for the agents (fast, supports function calling), `google/gemini-3.5-flash-lite` as the backup model, and `google/gemini-embedding-2` for RAG.
- **Where it runs:** secure **Vercel serverless API routes**. The API key lives only in a server environment variable and never reaches the phone.
- **Agents, not chatbots:** each agent **reasons and calls tools in a loop** (Gemini function calling) before it decides anything.
- **RAG:** the agents search two knowledge bases using Gemini embeddings: (1) an appraisal and haggling guide (prices, how to spot fakes, tactics), and (2) the player's own past haggles (for example, "this player opens at about 45% of the asking price").

## 3. What it does

### Example: one haggle, step by step (Customer Agent)
Player taps Offer → agent calls tools → Gemini reasons → decides → game code validates → reply and AI-thinking panel

| Tool the agent can call | What it does |
|---|---|
| get_item_truth | The real value, and whether the item is fake. Decided by the game code, not the AI, so the game is always fair. |
| get_customer_profile | Budget, mood, patience, honest or con artist. |
| evaluate_offer | How the player's offer compares with the value and the customer's limits. |
| search_knowledge (RAG) | Retrieves the most relevant appraisal and haggling tips. |
| recall_player_history (RAG) | Retrieves how this player usually haggles. |
| decide_counter (final) | Accept, counter at a price, or walk away, plus the in-character reply and reasoning. |

**Validation:** the game code checks every decision. No price breaks the customer's secret limit, and no deal is beyond what the player can afford. Anything invalid is corrected. The **"AI thinking" panel** shows the tools used and the reasoning; during a haggle it hides secrets so it can't be used to cheat, and it reveals everything once the deal ends.
**Auctioneer Agent:** its tools are `get_crate_truth`, `get_rivals`, `recall_player_history` and `search_knowledge`. Its final decision is each rival's secret maximum bid plus a hype line. The game code clamps every maximum to a fair range, and the rivals then bid live against the player on the timer.
**Market Master Agent:** it reads the player's performance (cash, profit, lives, fakes bought) and plans the next day's difficulty within fixed safe limits.

**Reliability: the demo never breaks.** If Gemini is slow (over about 9 seconds), runs out of credits, hits a rate limit or errors, the game automatically switches to built-in fallback formulas and pre-written lines. The player keeps playing, and the panel shows that the fallback was used.
**Usage logging and feedback:** every game is logged on the server: days reached, score, each AI decision, which model answered, response time and errors. A feedback form (star rating, what was fun, what broke) appears at the end of every game. This supports Milestones 3 and 4.

### Why AI makes this game genuinely better

- **Haggling and lying are language skills.** A formula can output a number, but it can't play a believable con artist or react to *how* you bargain.
- **It adapts to you.** RAG over your own history means customers and rivals learn your habits, so the game stays challenging.
- **Every playthrough is different**, because the AI generates each day.
- **It stays fair.** The game code owns the true values and the rules; the AI owns personality, negotiation and bluffing within those limits.

Educational game · in-game coins only, no real money · Haggle House by Sarth Raghuwanshi
