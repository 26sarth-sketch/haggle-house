# Learning notes: Haggle House

Your revision file for the viva. Every key concept and decision goes here in plain English. Read it the night before and the morning of the viva.

---

## Key deadlines

The handbook and the launch slides give different times. Plan for the **earlier** one and check Nexus daily.

| Milestone | Handbook | Slides | Plan for |
|---|---|---|---|
| M1 MVP document | Fri 11 Dec, 10:00 PM | Fri 11 Dec, 1:00 PM | ASAP |
| M2 Component map | Sat 12 Dec, 11:59 PM | Sat 12 Dec, 12:00 PM | Sat noon |
| M3 First players | Mon 14 Dec, 11:59 PM | Mon 14 Dec, 8:00 PM | Mon 8 PM |
| M4 Agent walkthrough | Tue 15 Dec, 11:59 PM | Tue 15 Dec, 8:00 PM | Tue 8 PM |
| M5 Go live | Thu 17 Dec, 11:59 PM | Thu 17 Dec, 8:00 PM | Thu 8 PM |
| Final submission | Fri 18 Dec, 11:59 PM | Fri 18 Dec, 11:59 PM | Fri 11:59 PM |
| Viva | Mon 21 / Tue 22 Dec, 9:30 AM–1 PM | same | |

---

## Decision 1: Why Haggle House?

We compared 16 ideas, including trading, fighting, platformer, trap, detective and negotiation games.

**Why this one won:**
- **Haggling and lying are language skills.** That makes the answer to "why do you need Gemini?" obvious. A formula can produce a number, but it can't play a convincing con artist or adapt to how you bargain.
- **It uses all 3 AI types the handbook lists:** a smart opponent (customers), generated challenges (each day's customers) and adaptive difficulty.
- **It's turn-based,** so Gemini's 1–3 second response time doesn't matter.
- **The game code owns the truth** (real values, fakes), which keeps it fair and checkable.
- **It fits a business school:** pricing, negotiation, margins.

**Why we rejected real-time games (Mario-style, fighting games):** they need reactions about 60 times a second, but Gemini takes 1–3 seconds. Gemini couldn't control the action, so the AI would be a side feature. The physics and animation would also take up the week.

---

## Concept: What is an AI agent?

An **agent** is an AI that doesn't just answer once. It works in a loop: **think → use a tool → read the result → think again → decide.**

- In Haggle House, each customer is an agent. Before replying to your offer, it checks the item's true value, its own budget and your habits, then decides.
- **Function calling** is how Gemini uses tools. We describe each tool (name, what it does, its inputs) to Gemini. Gemini replies "please run `evaluate_offer` with these inputs", our code runs it and sends back the result, and Gemini continues.
- **Analogy:** a salesperson who checks the price list and the customer file before answering, instead of guessing.

## Concept: What is RAG?

**RAG = retrieval-augmented generation.** Before the AI answers, it looks things up in *our* notes and uses what it finds.

1. We write short notes (appraisal tips, haggling tactics) and store the player's past haggles.
2. **Embeddings:** Gemini turns each note into a list of numbers that captures its meaning. Notes with similar meanings get similar numbers.
3. When the agent needs help, its question is turned into numbers too, and we find the closest notes. This is called **similarity search**.
4. The top 3 notes are given to Gemini to use in its decision.

- **Why:** it makes the AI's answers grounded in facts we control, and personal to the player.
- **Analogy:** an open-book exam. The AI flips to the right page before answering.

## Concept: Why does the game code own the truth?

Language models can make things up (this is called **hallucination**). So the **game engine** decides the real value of each item and whether it's fake. Gemini decides the personality, the haggling and the lying, **within limits the code sets.**

- **Validator:** checks every AI decision against the rules (for example, no price below the customer's minimum, and the player can't spend money they don't have).
- **Fallback:** if Gemini fails, is slow (over 4 seconds) or hits a rate limit, a simple formula and pre-written lines take over, so the demo never breaks.

## Concept: Why keep the API key on the server?

Anything in the frontend code can be seen by anyone who opens the website, so a key there could be stolen and abused. We keep `OPENROUTER_API_KEY` in a **Vercel environment variable** that only the server-side API route can read.

- **Analogy:** the till key stays in the back office, not on the shop counter.

---

## Milestone 2: How a single tap flows through the system

Player taps Offer → frontend sends the offer → API route (holds the key) → Gemini agent loop (tools + RAG) → validator checks it → log saved → reply shown on the phone with the "AI thinking" panel.

---

---

## Decision 2: Model choice (checked against Google's Gemini docs and OpenRouter's live model list, 11 Dec 2026)

**How we reach Gemini:** Mesa gave us an **OpenRouter** key (it starts with `sk-or-v1-`). OpenRouter is an AI gateway: one key, many models, with an OpenAI-style API. We call **Google's Gemini models through OpenRouter**, so the whole AI still runs on Gemini.

| Job | Model | Why |
|---|---|---|
| Customer agents and the day planner | `google/gemini-3.6-flash` | A stable (not preview) Flash model, which means fast and cheap. It supports tool calling. Reasoning is set to **minimal effort** (`reasoning: { effort: "minimal" }`) for the lowest latency, so customers reply in a few seconds. |
| Backup model | `google/gemini-3.5-flash-lite` | The docs call it the fastest, most cost-effective stable model. Used automatically if the main model isn't available to our key. |
| RAG embeddings | `google/gemini-embedding-2` | Google's latest embedding model, via OpenRouter's embeddings endpoint. Each note becomes 3,072 numbers. |

**Why not the biggest model?** Haggling needs quick replies, not deep research. A slow customer would kill the fun, and our tools already give the agent the facts it needs. **Speed beats raw intelligence here.**

All three can be changed in Vercel settings (`GEMINI_MODEL` etc.) without touching code.

**How the call works:** our server sends a plain HTTPS request to `https://openrouter.ai/api/v1/chat/completions` with the model name, the conversation and the list of tools. No SDK is needed. We send the whole conversation each time and run the tools ourselves. Embeddings go to `/api/v1/embeddings`. All of this lives in `lib/ai/gemini.ts`.

---

## How the build is organised (what each file does)

| File | What it does | Analogy |
|---|---|---|
| `components/Game.tsx` | Everything you see and tap on the phone | The shop counter |
| `app/api/day/route.ts` | Plans each day (adaptive difficulty) and creates the customers | The morning manager |
| `app/api/customer/route.ts` | Receives your offer, runs the customer agent, checks the answer, logs it | The back office |
| `lib/game/engine.ts` | The rules: real values, fakes, price limits, validator, backup formula, scoring | The rulebook and referee |
| `lib/game/catalog.ts` | The items (with clues) and the customer characters | The stock list and cast |
| `lib/ai/agent.ts` | The reusable agent loop: think → call tool → read result → repeat | The salesperson's brain |
| `lib/ai/customerAgent.ts` | The customer's tools and instructions (prompt) | The salesperson's training |
| `lib/ai/plannerAgent.ts` | The Market Master agent that sets each day's difficulty | The store manager |
| `lib/ai/rag.ts` + `knowledge.ts` | RAG search with embeddings, plus the player's habit summary | The notebook |
| `lib/server/seal.ts` | Encrypts secrets so the phone can carry them but not read them | A sealed envelope |
| `lib/server/log.ts` | Records every AI decision, game result and feedback form | The CCTV and the logbook |

## Concept: The agent loop in our code (`lib/ai/agent.ts`)

1. We send Gemini the customer's instructions, the conversation, and the list of tools.
2. We set **`tool_choice: "required"`**, which means Gemini must call a tool every turn and can't just chat.
3. **Turn 1:** Gemini calls the information tools, often several at once: `get_item_truth`, `get_customer_profile`, `evaluate_offer`, `recall_player_history` and `search_knowledge` (RAG).
4. Our code runs those tools and sends the results back.
5. **Turn 2:** Gemini calls `make_decision` with accept, counter or walk, a price, an in-character reply, and its reasoning.
6. Safety limit: at most 4 turns. On the last turn, only `make_decision` is allowed.

## Concept: The validator (`validateDecision` in `engine.ts`)

The AI's decision is checked before the player sees it:
- If the player met the customer's price, the customer **must** accept.
- The AI can't accept a price beyond the customer's secret limit; that becomes a counter-offer.
- A counter-offer must sit between the two prices and never pass the secret limit. If not, the price is adjusted.
- Once patience runs out, the customer walks away (or accepts if the offer is fine).

If anything is corrected, the "AI thinking" panel shows "Rule check: …", which proves the safety net works.

## Concept: The backup plan (fallback)

If there's no key, Gemini errors, it hits a rate limit, or it takes over 9 seconds:
- Customers use `fallbackDecision`: accept if the offer is close enough and within the limit, otherwise counter at the midpoint, and walk when patience runs out.
- The Market Master uses the standard settings for that day.
- The thinking panel says "Backup rules used: [reason]", and the reason is logged.

**Tested on 11 Dec with no API key:** the whole game played end to end on backup rules, and tampered data was rejected.

## Concept: Sealed envelopes (`seal.ts`)

There's no database for game state. The server encrypts each customer's secrets (true value, fake or not, price limit) with AES-256-GCM and hands the phone the scrambled text. The phone sends it back with each offer, and only the server can open it. If anyone edits it, opening fails ("Invalid or tampered game data"). The haggle's progress (current price, round) is sealed the same way, so players can't cheat by faking the customer's price.

## Concept: Environment variables

- `.env.local` holds secrets on your Mac (`OPENROUTER_API_KEY`, `GAME_SECRET`). It's ignored by git, so it never reaches GitHub.
- On Vercel, the same values go in Project → Settings → Environment Variables.
- `/api/health` tells you whether the key is set (true or false). It never shows the key itself.

---

---

## Deployment (Vercel), set up 11 Dec 2026

- **Live link:** https://haggle-house.vercel.app (public, works on phones)
- **How it works:** the Vercel project `haggle-house` is linked to the GitHub repo `26sarth-sketch/haggle-house`. **Every push to `main` automatically rebuilds and updates the live site** in about a minute.
- **Environment variables on Vercel** (Project → Settings → Environment Variables):
  - `GAME_SECRET`: a random 64-character secret that seals the game data (set as "Sensitive").
  - `OPENROUTER_API_KEY`: your Mesa OpenRouter key (you add this yourself, also as "Sensitive").
- **Why the long URLs ask for a Vercel login:** Vercel protects each build's unique address (Deployment Protection). The main short address is public, so always share **haggle-house.vercel.app**.
- **Check the AI is connected:** open https://haggle-house.vercel.app/api/health and look for `"hasKey":true`.
- **Where to see logs:** Vercel → haggle-house → Logs. Search for `[haggle-log]` to see every AI decision, its source (Gemini or backup) and any errors.

**Analogy:** GitHub is the recipe book, Vercel is the restaurant kitchen. Whenever you update the recipe, the kitchen automatically starts cooking the new version.

---

*More sections will be added as we go: testing with real players, the Loom script and troubleshooting drills.*

## Live AI test (11 Dec 2026, on haggle-house.vercel.app)
- **Day planner (Day 2):** Gemini called 4 tools (base settings, player performance, player habits, RAG search), then chose the difficulty. Its reasoning: the player made 600 profit but bought a fake, so it kept the difficulty steady. Took about 6 seconds.
- **Honest seller (Haggler Hank, gold coin):** every turn Gemini called all 5 tools at once, then decided. It used RAG notes and the player's habits ("opens low, often skips inspecting"). Each reply took about 3 seconds.
- **Con artist (Slick Vinnie, fake ring worth 260):** asked 3,260, lied ("belonged to my darling grandmother"), and accepted 1,910 before the player inspected. The reveal showed the fake. This is the core lesson of the game: inspect before you buy.
- **Validator caught a real mistake:** Hank countered 675, which is below the rules' minimum step, so the rule check moved it to 680. The reply text now shows the corrected price too.
- **Fix made after testing:** the "AI thinking" panel was showing the customer's secret limit and fake status mid-haggle, which would let players cheat. Now that reasoning stays hidden until the haggle ends. Add `?demo=1` to the URL to show it live for the Loom video.
- **Wrong-key test:** the game switched to the backup rules and logged "API key problem". It never crashed.

## The morning auction (added 11 Dec 2026)
- **What:** each day starts with an auction for a mystery crate (3 items, some may be junk, 1 visible through a gap). You bid against 3 AI rivals: Big Bruno (aggressive), Penny Pam (careful) and Duchess Dot (rich, stubborn). A 6-second countdown runs: "Going once… going twice… SOLD!"
- **Where the AI is:** a third agent, the **Auctioneer** (`lib/ai/auctioneerAgent.ts`). Before the auction it calls tools (`get_crate_truth`, `get_rivals`, `recall_player_history`, `search_knowledge`), then `set_rival_bids` to secretly choose how high each rival will go, plus the hype line.
- **Why rivals answer instantly:** Gemini decides the rivals' strategy *once*, at the start. The live bidding uses those secret limits, so nobody waits 3 seconds for an AI call in the middle of a countdown.
- **Engine rules (validator):** rival limits are clamped between 35% and about 105–115% of the crate's true value (higher each day), so the auction gets harder but never impossible (`lib/game/auction.ts`).
- **Fallback:** if Gemini fails, a formula sets the rivals (Bruno about 85–100%, Pam about 50–70%, Dot about 70–95% of the true value).
- **Viva line:** "Gemini plans the rivals' strategy like a coach before a match; the engine referees the live bidding."

## Visual upgrade (11 Dec 2026)
- **Cartoon faces** (`components/Face.tsx`): every character is drawn in SVG code, no image files. The expression changes with mood: happy, neutral, annoyed, angry, thinking, smug. The customer's face gets angrier as their patience runs out.
- **Money effects:** cash rolls up and down, coins burst when you earn, and a +/− amount floats up.
- **Sound** (`lib/sound.ts`): generated in the browser (cash register, gavel, buzzer, coin). There's a mute button 🔊 at the top.

## Shop levels and game graphics (11 Dec 2026)
- **Shop levels** (`lib/levels.ts`): 5 levels, 🧺 Junk Stall → 🏚️ Corner Pawn → 🏪 Trusted Dealer → 🏛️ Antique Emporium → 👑 Haggle Legend. XP comes from profit (÷5), deals (20), fakes spotted (40), auctions won (50) and saving the shop (100). It's saved on the phone (`hh_xp`), so every replay builds the shop up.
- **Perks:** each level adds starting cash (+250 per level) and changes the shop's look: wall colour, gold trim and decorations. A "SHOP UPGRADED!" celebration pops up on level-up.
- **Why it matters for marks:** it gives players a reason to replay (retention), which shows up in the usage numbers for Milestone 4.
- **Graphics:** drawn SVG scenes (`components/Scenes.tsx`): a shop front with an awning and sign, an auction yard with storage units and bunting, and shelves behind the counter. Chunky cartoon font (Lilita One), outlined 3D buttons, and item **rarity frames** (Common, Rare, Epic, Legendary) based on how valuable an item *looks*, so a fake can still glow "Legendary". That's the con.

## Painted scenes made with Gemini (11 Dec 2026)
- **What:** 5 painted, semi-realistic backgrounds in `public/scenes/`: shop front, shop interior, auction yard, inside a storage unit (shown when the crate opens) and the night street (day end and game over).
- **How they were made:** with Google's Gemini image model (`google/gemini-3.1-flash-image`, through OpenRouter and Mesa's key). The key stayed on Vercel: a temporary, password-protected server route generated the images, and it was then deleted. The prompts asked for "no people, no text, no logos", so the cartoon characters sit on top cleanly.
- **Why it's original:** the scenes are inspired by the storage-auction genre, but they're our own generated art. No art, characters or logos from any existing game.
- **Viva line:** "Gemini doesn't just play the characters. It also painted the world they live in."

## Storage unit auction (12 Dec 2026)
- **What changed:** the mystery crate is now a storage unit. When bidding opens, the roll-up door goes halfway up, so you can see one item from the doorway and the other boxes are in shadow.
- **Flashlight (1 per auction):** tap a dark box to get a glimpse and a clue, for example "A soggy, battered box. 'Smells funny'" (probably junk), or "Something tiny that sparkles" (probably jewellery). It costs you seconds on the clock, so it's a real decision.
- **How it's kept fair:** the flashlight asks the server (`mode: "flash"` in `/api/auction`). The server gives only a vague glimpse, never the value, and remembers inside the sealed auction token that you've used it, so you can't use it twice.
- **After the hammer:** the door slams shut and a padlock appears. If you won, you tap **Cut the lock** and the door rolls all the way up. If a rival won, they open it and you see what you missed.
- **Viva line:** "Real storage auctions only let you look from the doorway. I copied that rule, then added one flashlight so the player has a choice of where to look."

## Painted characters and items (12 Dec 2026)
- **What changed:** all 15 characters (11 customers, 3 rivals, the auctioneer) are now painted portraits, and all 15 items (12 valuables, 3 junk) are painted pictures instead of phone emoji. The storage unit has a painted roll-up door and a painted interior.
- **How they were made:** Google's Gemini image model through OpenRouter. As before, a temporary password-protected server route did the generating, so the key never left Vercel, and it was deleted afterwards. Each prompt asked for "a solid pure white background". A small macOS script then cut each picture out (it flood-fills the white from the edges and makes it transparent), so the characters stand in front of the scenes.
- **Originality check:** the first sneakers had a real brand's logo and the first comic hero looked too much like a famous superhero. Both were redrawn as original designs.
- **Mood:** a painted face can't change expression, so mood now shows as a small badge (😊 😒 😠 🤔 😏), and an angry character shakes.
- **Files:** `public/chars/`, `public/items/`, `public/scenes/storage-door.jpg`, `components/Art.tsx` (items) and `components/Face.tsx` (portraits, SVG fallback).

## More items, container choice and jackpots (12 Dec 2026)
- **Container choice (an idea borrowed from the storage-auction genre):** each morning you choose 1 of 3 containers. There are four types in total (`lib/game/containers.ts`):
  - **Old Garage:** 4 items, lots of junk, cheap, 5% jackpot chance, low risk.
  - **Storage Unit:** 3 items, a balanced gamble, 8% jackpot chance.
  - **Shipping Container:** 5 items, a big haul and a big price, 15% jackpot chance.
  - **Bank Vault:** only 2 items, but valuable, 30% jackpot chance. Never offered on day 1.
  Which three you're offered changes each day. Each container has its own painted door.
- **New items:** a silver tea set, brass telescope, signed cricket bat, 1950s radio, typewriter, vinyl records, gold pocket watch and display sword. They appear in containers **and** in the shop, because customers pick from the same catalog (`lib/game/catalog.ts`). There are also 3 new junk items (newspapers, a cracked pot, a rubber duck).
- **Jackpots:** a rare treasure (dinosaur fossil or jewelled crown, worth 3,200 to 6,000) can replace one item in a container. Opening it plays a gold "JACKPOT!" banner. If a rival won the container, it says "Missed a jackpot!" instead. The doorway peek never shows the jackpot, so it stays a surprise.
- **Still fair:** the game code (seeded random numbers) decides what's inside and whether there's a jackpot. The AI only sets how hard the rivals bid.
- **Art:** 13 more Gemini paintings (10 items and 3 doors), made the same safe way. I dropped two: a handbag that looked too much like a famous brand, and a statue that came out as a religious figure.

## Power-ups, lucky wheel and streaks (12 Dec 2026)
- **4 power-ups** (`components/Powers.tsx`). You start each game with 1 X-Ray, 1 Charm and 1 Freeze.
  - 🔬 **X-Ray** (shop, sellers only): tells you for certain whether the item is fake. The server checks the sealed item and returns only `isFake` (`mode: "xray"` in `/api/customer`).
  - 💬 **Charm** (shop): the customer goes 10% further on price and stays one round longer. The server saves `charmed: true` inside the sealed haggle token, and the AI agent is then given the softer secret limit. So Gemini really does become more flexible, and the rule checker uses the same limit.
  - 🔦 **Flashlight+** (auction): a second flashlight look. The server allows 2 looks only when this is used.
  - 🧊 **Freeze** (auction): adds 5 seconds to the countdown.
- **Daily Lucky Wheel:** one free spin every morning on the day screen. It can land on a power-up, coins (+100, +300, +600) or +150 score.
- **Deal streaks:** every good deal in a row (buying a genuine item, or selling at a profit) adds to your 🔥 streak. Every 3 in a row pays a free power-up and bonus points. Buying a fake or selling at a loss breaks it.
- **Viva line:** "Power-ups change what the AI agent is told, not just the screen. Charm lowers the secret limit the Customer agent sees, so Gemini itself bargains differently."
- **Honest limitation:** power-up counts live on the phone, so a determined cheater could edit them. That's fine for a single-player game. The item's value and fake status never leave the server.

## The new auction: 3 containers a day (12 Dec 2026)
- **What changed:** every morning, 3 containers are auctioned **one after another** (the order is fixed by the game's seed). They're bigger now: Garage 6 items, Storage Unit 5, Shipping Container 7, Vault 4.
- **5-second inspection:** some items sit in the open. Tap one and you get a **value range** (for example 💰430–700), never the exact value. Sealed 📦 boxes stay a mystery unless you use a 🔦 Flashlight power-up. The jackpot is never in the open.
- **Bidding:** the rivals open with a short bidding war (made on the server, so it can't be faked). Then you **Bid** or **Leave**. The auctioneer calls "Do I hear…?", then "Going once… going twice… SOLD!" in text and in a spoken voice, using the browser's free built-in text-to-speech (muted when sound is off).
- **When you leave:** the rivals keep fighting. The server raises the price until only the rival with the deepest pockets is left (second-highest max + one step).
- **Van and yard:** win a container, cut the lock, and pick up to **3 items a day** for your shop. The yard buys the rest immediately for **70%** of value. This is a real decision: sell safely now, or haggle in the shop for more.
- **Speed:** while you bid on one container, the next one is already loading in the background, so it starts in about 0.1 seconds even though the Auctioneer AI runs once per container.
- **Screen layout:** the genre's standard layout (inside the container, bidders down the side, big Leave and Bid buttons). It uses our own painted characters, doors and colours. Nothing is copied from any existing game.
- **Viva line:** "The Auctioneer agent now runs three times a day, once per container. Each time it reads the real contents and the player's habits, then secretly sets each rival's limit. The engine clamps those limits, so the AI can't cheat."

## Auction polish: the full "morning at the yard" loop (12 Dec 2026)
What changed, in the order you see it:
1. **Today's rivals** card before the first container: each rival introduces themselves with a taunt; the Auctioneer AI's hype line sits underneath. Press START.
2. **SKIP** button during the 5-second look, if you've seen enough.
3. **Speech bubbles show bid amounts** (💰270 plus the rival's line). Your own bids appear next to YOU ("Me!"). The auctioneer varies his calls: "Now 290?", "Who'll make it 500?", "At 1,800, going once…".
4. **Cut the lock**: tap the padlock with the bolt cutters; it drops and the door rolls up.
5. **Tap to collect**: each tap pulls one thing out. Its name and value float up, cash falls, and the Paid / Value scoreboard counts up.
6. **Container result reel**: profit or loss rolls into place like a fruit machine.
7. **Choose items to take**: van slots at the top (slots used earlier today show 🔒), items sorted by value, "Sell now" total for the yard.
8. **Today's yard results**: you vs the three rivals ranked by profit (worth − paid) across the 3 containers.

Viva line: "The screens are presentation only. Every number (prices, item values, who wins) still comes from the server agents, so the UI can't be used to cheat."
Note: the layout was inspired by the auction-game genre, but every character, name and piece of art is our own.

## Phase 1: pacing (12 Dec 2026)
- **One queue controls the rhythm** (`lib/pacing.ts`). Every rival pause, speech bubble and price change is a "beat", played one at a time. The clock only restarts when the queue is empty, so nobody talks over anybody and you never lose time while reading.
- **Personality in the timing:** Rose thinks for 1.2-1.6 seconds, Hank for 1.9-2.5. A speed setting (Chill / Normal / Fast) scales everything.
- **New rivals:** Rose, Vinnie, Hank, Tiffany and Cordelia; 3 turn up each day. The Auctioneer agent's tool is built for that day's three.
- **Viva line:** "The speed setting only changes how fast the story is told. The server decides every bid, so playing on Fast or Chill gives no advantage in the rules."

## 3D storage room (12 Dec 2026)
- The room is one SVG drawing with perspective (slanted walls, floor lines running to the back), not a 3D engine. It looks 3D but loads instantly on a phone.

## Phase 2: fun bidding (12 Dec 2026)
- **Tiffany's snipe** lives on the server, in the "settle" step. When the clock runs out and you're winning, the server checks whether she can afford one more bid. If so, the auction is back on. It's on the server so nobody can skip it by editing the page.
- **Vinnie's bluff:** if nobody else can beat you and the next price is just above his limit, he bids anyway about 6 times in 10. Raise again and he folds. Walk away and he's stuck overpaying.
- **Big bids:** hold BID to charge. A jump of 4 steps or more lowers Hank's and Vinnie's secret limits by 8%, once per container.
- **Read room** (power-up): the server turns each secret limit into a vague label (nearly out, some left, deep pockets, bluffing). The real numbers are never sent.
- **Hype meter:** fills with each bid; past half, the screen edges glow and a heartbeat plays.
- **Opening crates:** each item glows in its rarity colour and the profit counts up. If a rival wins, you see what you missed.
- **Combo:** good deals in a row multiply bonus points: x1, x1.5, x2, then x3 at five. One bad deal resets it.
- **Haggle duel:** patience is a bar that drains with each offer (never with time), and offers slide in like a chat.
- **Viva line:** "The AI sets each rival's limit; simple server rules turn that limit into behaviour like bluffing and sniping. That keeps bids instant and fair while the rivals still feel different."

## Phase 3: the cartoon makeover (12 Dec 2026, replaced on 13 Dec, see "The painted look" below)
- **Our own icons:** 119 cartoon icons drawn in code and packed into one 32 KB colour font (`scripts/build-icons.py` makes `public/fonts/hh-icons.woff2`). Normal emoji look different on iPhone, Samsung and Windows; ours look the same everywhere.
- **The living yard** (`components/ui/YardScene.tsx`): four layers (sky, hills, units, clutter) slide at different speeds, which your eye reads as depth. That trick is called parallax. The sky goes from morning on day 1 to sunset on day 2 and night on day 3.
- **Portrait cards** (`components/ui/PortraitCard.tsx`): rivals breathe while waiting, rock while thinking, jump when they bid and slump when they fold. The springy movement uses a library called Motion (the new name of Framer Motion).
- **Music** (`lib/sound.ts`): an 8-bar tune played note by note by the browser, so there is no music file and no copyright question. It speeds up slightly as the hype meter fills. It has its own on/off button on the home screen; the speaker button mutes everything.
- **Vibration** (`lib/haptics.ts`): small buzzes on bids, sales and strikes. Works on most Android phones; iPhones ignore it. Off when muted.
- **Landscape:** the scene sits on the left and the buttons on the right.
- **Reduced motion:** if the phone's "reduce motion" setting is on, the animation and vibration switch off.
- **Viva line:** "We drew everything in code (SVG) instead of loading big pictures and music files. It keeps the game quick to load, and the rules and the AI didn't change at all in this phase."

## Phase 4: reasons to come back (12 Dec 2026)
- **30-second tutorial** (`components/Tutorial.tsx`): you learn by tapping: check, bid, walk away, inspect, spot a fake. It shows up the first time you open the shop, and it uses fixed numbers so it never waits for the AI.
- **Daily crate:** one crate a day, the same for everyone, one try, 8,000 coins. A **seed** is a starting number for the random generator; the same seed always gives the same crate. The server makes it from the date plus a secret, so nobody can work out the contents early. It changes at midnight, India time.
- **Why the daily doesn't use the AI for rivals:** an AI can answer slightly differently each time, which would be unfair in a competition. The built-in formula gives everyone identical opponents. The main game still uses the Auctioneer agent.
- **Share cards** (`components/ui/ShareCard.tsx`): the picture is drawn on the phone itself and nothing is uploaded. The daily's coloured squares show how your bidding went without giving away what's in the crate. You also get a card for a legendary find, 1,000+ profit on a container, or 800+ on one sale.
- **Top runs, daily streak and styles** (`lib/progress.ts`, `components/Cosmetics.tsx`): saved on your own phone. XP unlocks card colours, badges and awnings. They only change looks, so nobody gets an unfair advantage from them.
- **Bug fixed:** the last customer's bonus was missing from the final score, because the score was read before the bonus had been saved.
- **Known limits:** the leaderboard is per phone, not worldwide, and someone could clear their browser data to replay the daily. A shared leaderboard would need player accounts and a database.
- **Viva line:** "The daily crate is a fairness problem: same seed, same rivals, same budget for everyone. That's why we chose rules over AI in that one place."

## The painted look (13 Dec 2026)
- **What was wrong:** the Phase 3 cartoon street sat behind realistic oil-painted people and items. Two art styles on one screen look like a collage. On top of that everything was bright and outlined, so nothing stood out, and on a laptop the game was a phone-sized strip.
- **The rule now: one art style.** Everything looks like the same oil painting of a lamplit pawn shop. Colours come from the subject: dark walnut, brass, cream price tags. Green only means "go" and dark red only means "stop".
- **Real places instead of drawings:** the home screen is the full shop-front painting, customers stand behind the painted shop counter, and the auction happens inside painted rooms (`components/ui/Backdrop.tsx`, `ShopInterior.tsx`, `StorageRoom.tsx`).
- **No new AI images were bought.** `scripts/build-art.py` reuses the paintings we already had: it cuts the wooden chest out of one, builds the four container rooms from textures in others, and cleans the white bits left inside handles and rings.
- **Warning:** run `build-art.py` only on the original pictures, or it trims the edges twice.
- **Laptop layout:** the scene takes the big left side and the controls sit on the right. Phones keep the single column.
- **Nothing in the rules changed.** Bidding, values and the AI agents are the same code as before. Only the look changed.
- **In the viva:** "Our first makeover mixed two art styles and looked cheap. We fixed it by choosing one style and removing things, not by adding more."

## Learning from Bid Wars (14 Dec 2026)
- **How we compared:** Bid Wars is a phone app with no browser version, so we studied its guides, its store reviews and our own screenshots instead of playing it on the computer.
- **What it does better than our old version:** story missions to chase, finds you can have appraised or restored, and lots of reasons to come back.
- **What its players complain about:** waiting hours for energy, adverts after every game, and the same loot again and again. We have no energy and no adverts.
- **The workbench** (`components/Workbench.tsx`): once a day you rub the grime off one find with your finger. The cloth wears out, so tidy strokes win. Fair is +8%, fine is +18%, mint is +30%.
- **Why the server decides the value** (`mode: "restore"` in `app/api/customer/route.ts`): the phone only says how clean the item got. The server picks one of three fixed steps, works once per item, and refuses fakes. We tried restoring the same item twice and sending an edited item: both were refused. A cheater could still claim "100% clean", but the most they gain is 30%.
- **It links to the AI:** a restored item's description changes, so the AI buyer knows it was "beautifully restored" when it haggles.
- **Missions** (`lib/missions.ts`): three a day, one for the auction, one for the shop and one for skill. Each pays 150 stars; all three give a free power-up.
- **The collection** (`lib/album.ts`): 22 things in 6 sets, saved on the phone. Only items you take to your shop count, so you must choose between the new item and the most valuable one. A finished set gives a perk in every run.
- **In the viva:** "We looked at what Bid Wars players love and hate. We made our own version of the good parts, left out the waiting and the adverts, and kept what they don't have: customers who are real AI characters you haggle with."

## The packed auction room (14 Dec 2026)
- **What was wrong:** our room showed about three things on an empty floor, with the bidders and a big clock covering part of it. In Bid Wars' store pictures the unit is packed to the walls, so you keep wondering what's buried.
- **The art** (`scripts/build-heaps.py`): a small script cuts boxes, a bicycle, lamps, covered furniture and shelves out of our own paintings, then stacks them into four different rooms. No Bid Wars art is used.
- **More to find** (`lib/game/containers.ts`): 7 to 11 things in each container instead of 4 to 7, with 3 to 6 out in the open. Each container has one "star item" worth far more than the rest (`STAR_MULT` in `lib/game/auction.ts`).
- **Keeping it fair:** more things would mean more money, so each item is worth a bit less. We simulated 4,000 containers of each type before and after: the average total changed by less than about 25%, and by under 10% on day 1.
- **What's scenery and what's real:** anything with a price tag or a "?" is in the container. The furniture behind is only scenery.
- **Clean screen** (`Stage` in `components/Auction.tsx`): bidders stand on a rail under the room, and the price hangs on a sign with the clock along its bottom edge.
- **The tempting part:** tap a find and it gets a price tag. The line "You've seen 810 to 1,220, plus 4 sealed" adds the tags up, and turns red when the price goes past it. Then you are gambling on the sealed boxes.
- **No hints for cheaters:** the kind of sealed box (chest, cardboard, covered painting) is only for looks. The real contents stay on the server.
- **In the viva:** "We didn't copy their pictures. We asked why their room is tempting: it's full, and you can only see part of it. Then we built that with our own art."

## Fitting every screen (14 Dec 2026, replaced later the same day by "Touch first" below)
- **Three layouts, one game** (the end of `app/globals.css`):
  1. *Upright phones* (also a closed Samsung Fold): one column.
  2. *Opened Fold and upright tablets*: the auction room goes full width with the controls under it; the shop shows the customer on the left and the prices on the right.
  3. *Sideways phones, tablets and laptops*: the scene on the left, the controls on the right.
- **Height matters as much as width.** A phone browser's own bars steal about 100 to 150 pixels, so the BID and Offer buttons used to fall off the bottom. Now the painting shrinks in steps and the buttons never do.
- **Buttons that stay put** (`.stick`, `.deal-bar`): the next step rides along the bottom edge, so you never scroll to find it.
- **Tablets aren't just big phones:** `--z` enlarges the whole game 1.15 to 1.5 times so it fills the screen. The workbench is never enlarged, because rubbing needs the finger and the picture measured the same way.
- **Notches:** `viewportFit: "cover"` draws the painting behind the notch, and `env(safe-area-inset-…)` keeps the buttons clear of it.
- **How we tested:** a script played a whole game and photographed every screen at 15 sizes, from 320 x 568 to 1440 x 820. It also flagged any button outside the screen.
- **A bug we caused and caught:** the new auction price tags reused the style name `price-tag` from the shop, which bent the shop's price cards out of shape. They are now called `loot-tag`. Lesson: one name, one job.
- **In the viva:** "We design for the space the player actually has, not the size printed on the box. The art is allowed to shrink; the buttons aren't."

## Touch first (14 Dec 2026)
- **What was wrong:** next to Bid Wars our game was panels, boxes and sentences with small pictures in them. You read it and pressed buttons, like a form. A phone game is one big picture that you put your fingers on.
- **The new rule:** each screen is one full-screen scene. Every action is a movement, not a button with a sentence on it.

| What you do | How you do it now |
|---|---|
| Open a container | Pull the door up with your finger |
| Bid | Push your paddle up. The further you push, the higher you bid |
| Open your crate | Cut the lock, then swipe across the boxes to smash them |
| Choose what to keep | Drop three finds into the van |
| Set a price | Drag YOU along a rope; their face sits at their price |
| Make the offer | Push the coins across the counter |
| Say no | Swipe the customer off the screen |
| Spin the wheel | Flick it |

- **Words became pictures:** a hand shows each gesture once instead of a sentence explaining it. Hearts show your chances left, and a face on the rope shows how close you are. The AI characters now answer in 12 words or fewer instead of 30 (`lib/ai/customerAgent.ts`), so the AI is also part of the faster pace.
- **Faster:** pauses were cut and most screens move on by themselves (`lib/pacing.ts`). Each player can still choose Chill, Normal or Fast.
- **How one layout fits every phone** (`components/ui/Screen.tsx`): each scene is drawn on a pretend canvas of at least 393 x 660 (upright) or 760 x 470 (sideways). The code then enlarges or shrinks the whole canvas to fit the real screen, like resizing a photo. This replaced the three separate layouts above.
- **Your wallet** (`Purse` in `components/ui/Fx.tsx`): when you earn, coins fly from the middle of the screen into it and then the number counts up. Players notice a gain they can see moving.
- **What did not change:** the prices, the odds, the hidden limits and the AI agents. The phone still only sends "I offer 570"; the server and the AI decide what happens.
- **Still works without touch:** every gesture also works with a tap, a mouse or the keyboard, and the "reduce motion" setting still switches the movement off.
- **How we tested:** a script played whole three-day games using only touches and photographed each screen. It played on ten screen sizes, from a small old phone (320 x 568) through a Fold, both ways up, and a tablet (1024 x 1292) to a laptop (1440 x 820). No game had an error.
- **Three more tests, and what each one is for:**
  - *Random tapping:* about 1,400 random taps, double taps and swipes, like a toddler with the phone. Nothing crashed and no screen went blank.
  - *Slow phone:* the processor was slowed to a quarter of its speed. Every screen still drew 60 pictures a second, which is what "smooth" means on a phone.
  - *Reduce motion:* one whole game with the phone's "reduce motion" setting on, to check that nothing waits for an animation that never plays.
- **Bugs the tests found (good viva examples):**
  - A running total covered a box so you couldn't tap it.
  - A careful player could not earn "Mint" on a long thin necklace, because the cloth wore out too soon. Now the amount of cloth depends on the shape of the item (`components/Workbench.tsx`).
  - A long AI answer grew upwards and covered your hearts and wallet. Now a long answer is written in smaller letters, and the server cuts anything over 160 letters at the end of a word (`components/Counter.tsx`, `lib/ai/customerAgent.ts`).
- **A limit of our testing:** the real Gemini only answers on the live site, because the key lives only on Vercel and never on a laptop. So all the tests on the laptop used the backup rules. On the live site Gemini takes about 3 to 4 seconds to answer.
- **Checked on the live site after publishing (14 Dec 2026, about 4 PM):** the test robot played a real morning and shop on haggle-house.vercel.app with no errors. Gemini gave nine answers of 8 to 11 words each, for example "Even stitching means pure quality! How about 800 coins instead?". Each answer took between 2.6 and 4.7 seconds. The AI brain panel showed "Gemini" and its five steps (item, profile, offer, your habits, guide).
- **In the viva:** "We asked what the player's finger is doing on each screen. If the answer was 'pressing a button', we looked for a movement that means the same thing."

## The vault and bidding upgrade (14 Dec 2026, evening)
We put our auction next to the Bid Wars screenshots again and asked what makes theirs more exciting.

| What Bid Wars does well | What was weak in ours | What we built |
|---|---|---|
| The goods stand out from the room | Our goods and the clutter were the same brown | A lamp lights the goods, the room behind sits in shadow, and dust drifts in the light (`RoomLight` in `components/ui/StorageRoom.tsx`) |
| Opening the door is a moment | All four doors just slid up | Each container opens its own way: garage and storage roll up, the shipping container swings open in two halves, and you spin the vault's wheel (`MovingDoor` in `components/ui/ContainerDoor.tsx`) |
| You always know who is winning | Only a small paddle showed it | A crown flies to whoever is leading, and into your paddle when it's you |
| The countdown feels tense | "Once… twice…" was in a small speech bubble | "Going once…" slams across the room with a swinging gavel, and the room creeps closer as bidding heats up |

- **Reading the risk at a glance:** the small tag next to the price, for example "870 +4?", means the things you tapped are worth about 870 and 4 boxes are still sealed. It turns red when the price goes past it, so you know you are gambling.
- **How the vault wheel works:** it is the same door painting cut into a circle and laid exactly on top of itself. Only the circle turns, so it looks like a real wheel without any new art.
- **What did not change:** prices, odds and the AI rivals. This was only about what you see and touch.
- **No Bid Wars art is used.** We took the idea (light, doors, tension), not their pictures.
- **In the viva:** "We compared four moments: the first look, the door, who is leading, and the last seconds. For each one we asked why theirs felt better, then built our own answer."

## The containers rebuilt in 3D (14 Dec 2026, night)
**What was wrong:** the rooms were flat paintings with cut-out things stuck on top. Sizes didn't match, nothing really stood on the floor, and the same cardboard stack repeated. In Bid Wars you see a plain, bright room and things standing in it.

**What we did:** we modelled all four containers in real 3D (walls, shelves, workbench, old sideboard, ladder, crates, trunk, suitcase) with a free tool called three.js. Then we lit them, saved them as pictures, and the game uses those pictures.

- **Soft, natural light:** each picture is really about 200 drawings averaged together. The sun, the lamp and the glow from the walls move a tiny bit each time, so shadows come out soft like in real life. (We first tried a movie-style method called path tracing. It took 4 minutes a picture and mixed up our materials, so we changed to this one: about 2 seconds a picture.)
- **Real shadows for the boxes:** we drew every room twice, once empty and once with the sealed boxes. The difference between the two pictures is the shadow. So when a box is taken away, its shadow goes too.
- **Right place, right size:** the 3D model tells the game the exact spot and distance of every place something can stand (`lib/rooms.json`). A thing on the back shelf is drawn smaller than the same thing near you. Small things go on the table and shelf, and big things stand on the floor.
- **Still fast on phones:** the 3D work happened once, on our laptop. Players only download finished pictures, about 100 to 190 KB for each container. It still ran at 60 frames a second in our simulated phone test.
- **Where it is:** `scripts/rooms3d/` makes the pictures, `components/ui/StorageRoom.tsx` shows them, `lib/goods.ts` says how big each thing is.
- **What did not change:** prices, odds, rivals and the AI.
- **In the viva:** "We didn't copy their art. We worked out why their room felt real (light, shadow, size and things touching the floor) and built our own rooms in 3D with the same rules."

---

## Milestone 3: collecting proof from real players (17 Dec 2026)

**What we added.** The game now reports four moments to our server: someone **starts playing**, someone **finishes a day**, someone **finishes the game**, and someone **sends feedback**. Feedback can be given at any time from the **💬 Rate us** button on the home screen, from a short pop-up after day 1 (shown once), or from the game over screen. After sending, a **thank-you card** shows the player's own answers, which they can screenshot as proof.

**Where it goes.** The phone sends a small message to our route `/api/log`. That route only accepts these four kinds of message and cuts every message to a small size, so nobody can fill our logs with junk. `lib/server/log.ts` prints each record to the Vercel logs and, if a database is connected (Supabase), also saves it as a row in an `events` table.

**Why a database matters.** Vercel's free plan keeps logs for only **1 hour**. A database keeps them for good, so we can count our players and show their feedback in the viva.

**Privacy.** We collect no email, phone number or location: just the name the player types (a nickname is fine), the kind of device and screen size, and game stats. This is the idea of **data minimisation**: collect only what you need to answer your question.

**Explain it to me.** It's like a shop's footfall counter plus a comment box. The counter tells you how many people came in and how far into the shop they walked. The comment box tells you why they left.

**Viva line:** "To test with real players we log four events (start, day end, game end and feedback) through one small server route that accepts only those four types. We store no personal data beyond a nickname. Testers screenshot the thank-you card as proof, and the rows are kept in a database because Vercel's free plan deletes logs after an hour."

The full testing kit (message to send, screen-recording steps, results table) is in `docs/M3_User_Testing.md`.

## Fix from tester feedback: "there's no option to write my name" (18 Dec 2026)

**What testers said:** friends playing on their phones said they couldn't find where to type their name.

**Why it happened:** the name box was there, but it was styled as a gold shop sign. On a phone it read as decoration, not as a place to type. Most people went straight for the huge green Play button. The game then quietly named them "Shop owner", so every tester showed up in the records with the same name.

**What we changed:**
- The name box is now white with a ✏️ pencil and the words "Type your name". It glows gently until a name is typed.
- If you tap Play without a name, a "What's your name?" pop-up asks for one before the game starts. It won't accept an empty name. Old "Shop owner" players are asked once too.
- Pressing Go on the phone keyboard starts the game.

**Explain it to me:** it's like a shop with a guest book that looks like a painting on the wall, so nobody signs it. We made it look like a book with a pen, and the doorman now asks your name if you walk past it.

**Viva line:** "User testing showed that a design choice hid an important feature. We fixed it the same day, and that's why every tester in our database now has their own name."

**Later the same day, a name became compulsory and feedback got easier to reach:**
- Nothing that gets recorded can start without a name: Play, the Daily crate and Rate us all ask "What's your name?" first. The box now says "Type your name here".
- A 💬 Give feedback button now sits on the morning, shop and evening screens, so players can give feedback any time. They aren't limited to the home screen, the check-in after day 1 and the end of the game. The shop pauses while the form is open. The button isn't on the auction screen, because the auction clock keeps running and a player typing feedback would lose the container.
- **Why it matters for Milestone 3:** every record in the database now has a real name, so we can match each piece of feedback to the person who gave it.

## Making the game simpler to understand (18 Dec 2026)

**What the data showed:** on the morning of 18 Dec, four testers on phones started a game, but none of them reached the first auction. Only Sarth's own game got that far. We could tell because the usage log records "game started", and the auction asks the server for its first container as soon as you arrive there. For all four testers, that auction request never came. So people were getting lost on the very first screen of Day 1.

**Why:** the first morning asked a brand-new player to do three things in a row, with almost no words: read a newspaper, spin a lucky wheel, then look at a list of missions and find a round "Go!" button. Nothing said what the game was about.

**What we changed:**
- **Day 1 morning:** no lucky wheel. Instead, a card explains "How a day works" in three numbered lines: win containers at the auction, sell what's inside in your shop, and have more than your starting coins after Day 3 to win. The Go button is labelled **"Start the auction"**.
- **The newspaper** says "Tap to carry on".
- **Day 2 and 3 mornings:** the lucky wheel comes back, labelled "Tap the wheel for a free gift".
- **In the shop**, every customer has a coloured tag. Blue means "Selling to you: buy it cheap" and gold means "Buying from you: sell it high". Before, players had to guess from the customer's words whether they were buying or selling.

**Explain it to me:** it's like a board game. You don't hand someone every card at once; you show them what one turn looks like first. The extras (the wheel, missions) come in once they know the basics.

**Viva line:** "Our usage log showed exactly where new players dropped off, which was the first morning. So we cut that screen down and said the goal in plain words. That's using data from real players to fix a design."

## Faster loading, calmer rivals, an easy Feedback button and a Rules button (18 Dec 2026, afternoon)

**What testers said:** "the game takes long to load" and "the AI in the auction is too fast". The server log showed why the loading felt slow. Each time the game asks the AI for something, the AI takes 3 to 4 seconds, because it works in several steps (it calls tools to check prices and the player's history before it decides). It did this for the day plan before every morning, and for the first container of every auction. In the same log, one tester, riya, lost all three auctions to Cordelia.

**What we changed:**
- **Loading:** the AI now works while the player is busy with something else, instead of making them wait. Container 1 is set up while the player reads the morning screen, and tomorrow's plan is made while they look at the evening results. In testing, pressing Go showed the container in 0.05 seconds, and "Start day 2" opened the morning in 0.05 seconds. Containers 2 and 3 were already set up this way. Only Day 1's plan still has a short wait, right after pressing Play.
- **Calmer rivals:** each rival now "thinks" for about 1 to 2 seconds before bidding, where it used to be under 1. Their bid sign stays up twice as long, and the player gets 8 seconds to answer a bid instead of 5.6. The AI still decides how high each rival will go; only the pace changed.
- **Feedback:** the 💬 icon became a labelled **Feedback** button, because an icon on its own wasn't obvious.
- **Rules:** the welcome screen's "Learn" tile is now **Rules**. It shows the rules and controls straight away, with a "Try the practice round" button. The handbook asks for rules and controls on the welcome screen.

**Explain it to me:** it's like a restaurant that starts cooking your main course while you eat your starter. The food takes just as long to cook, but you don't sit waiting at an empty table.

**Viva line:** "Our AI agent takes a few seconds because it uses tools before it decides. We didn't cut the AI; we moved its thinking to moments when the player is busy, so the wait disappears."

## Shorter auctions (18 Dec 2026, evening)

**What the team said:** after the rivals were slowed down, the auctions felt too long. To find out where the time went, Claude played a full auction day with a timer running, then played it again after the changes.

**Where the time went (one container, before):** the door opening by itself took about 3.6 seconds. Looking around took 7 seconds. In the rivals' opening round, which lasted about 5.5 seconds, the player could only watch. Each time someone bid, the clock reset to 8 seconds. When the player stopped bidding, the rivals took another 5 seconds to finish. Bid wars also went up in tiny steps (20 coins, then 50), so one fight could take 25 to 35 bids.

**What we changed:**
- **The door** opens by itself after 1.6 seconds, and the look around takes 4 seconds. The "Go" button still skips it.
- **The opening round** is a quick flurry: only the last two rival bids are shown, so the player gets to bid after about 3 seconds instead of 5.5.
- **The clock** gives 6.5 seconds to answer a rival. When **the player** is winning, there's nothing to decide, so "Sold" comes after about 4.6 seconds instead of 8.
- **Rivals** answer in about 1.5 seconds, sign included. That's still slower than the very first version, so their bids can still be read.
- **Bid steps grow with the price:** 20 coins under 300, then 50, 100, 200 and 250 above 3,000. A war from 400 to 1,700 now takes 15 bids instead of 27.
- **The results screen** has a title ("Auction results: profit each bidder made today"), and its button is labelled "Open your shop".

**What the timer showed:** in a container where the player bid three times, the whole container took about 47 seconds before the change and about 36 after. In a container where the player only watched, it took about 26 seconds. The AI still decides how high each rival will go; only the pace changed.

**Explain it to me:** it's like a real auctioneer who speeds up when the price climbs fast and doesn't wait long when nobody is bidding. The suspense stays, but nobody stands around.

**Viva line:** "We had two pieces of feedback that pulled against each other: the rivals were too fast, but the auction was too long. So we timed every part and cut the dead time, like the waiting, the small bid steps and the long clock when you're already winning, instead of making the rivals rush again."

## Levels, a "YOUR TURN" signal, mouse clicks and the desktop shop (18 Dec 2026, night)

**What we were asked to fix (five things, in order):**
1. **Days became Levels** everywhere on screen: the morning title, the "How a level works" card, the round button to start the next level, the shop's top bar and the game-over screen. The rules now say: "Each level is harder, because the AI Market Master raises the difficulty." To make that true, the Market Master's instructions now say each level must be harder than the one before. Its headline is also told to say "level", not "day". The XP shop tiers were left alone.
2. **The newspaper's name** now just says "Haggle".
3. **The auction's "your turn" moment:** before, the paddle quietly switched from "…" to a price. Now "YOUR TURN!" flashes in the middle of the screen with a pop sound and a buzz, as the paddle turns green. On Level 1 only, the player gets 8.5 seconds to bid instead of 6.5, so new players can learn the paddle.
4. **Mouse clicks:** the Offer coins counted a click only if it was released within half a second, so a slower click did nothing. Now any click that hardly moves counts, however long it's held, and both buttons show a pointing hand on desktop. As a backup, if the drag code ever misses a click, the normal click still works, without bidding twice. Clicking the paddle while it isn't your turn makes it shake, so a click is never ignored.
5. **The desktop shop:** on wide screens the counter now sits lower, like on a phone. The customer has room above their head, and there is less empty counter at the bottom. The speech bubble also no longer runs under the Feedback button.

**How we checked:** we clicked everything with a real mouse on desktop-sized screens and timed the Level 1 bid window. The auctioneer said "going once" after 4.9 seconds and the hammer fell after 8.5. We compared the shop on a phone and on four desktop sizes.

**Viva line:** "A game played on a laptop needs to work with a mouse too. We found that 'tap' secretly meant 'tap quickly', which a mouse click doesn't always do. So we made a click count however it's done, and added a backup."

## The survey waits for the end, and phone buttons get breathing room (18 Dec 2026, night)

**The survey used to interrupt the game.** A pop-up asked for feedback 2.6 seconds after Level 1 ended, halfway through a run. Now it only opens on the summary screen once a run is over: about 3 seconds in, after the score has counted up (6 seconds if the player just reached a new shop rank, so the two moments don't clash). It asks once per visit, never if the player already sent feedback, and its title is now "How was your run?". The 💬 Feedback button is still there on every screen for anyone who wants to say something earlier. That's their choice, not a pop-up.

**The shop's bottom row on phones was packed edge to edge.** "Take their price" looked jammed against the right edge because the row had no spare space: the side buttons touched the big coin button with zero gap. The four side buttons are now a little smaller (still bigger than a fingertip), with 18 units of space from each edge and a small gap on both sides of the coins. Laptops are unchanged.

**How we checked:** we played a full three-level run on a phone-sized screen. We waited on both between-level screens (no survey), and the survey opened by itself on the final summary. We also measured the button gaps on three phone widths (360, 375 and 412 px).

**Viva line:** "Asking for feedback mid-run breaks the flow players are in. Asking at the end, when they've seen their score, gets better answers and doesn't annoy anyone."
