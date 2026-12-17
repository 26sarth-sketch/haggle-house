# Milestone 3: First players (testing kit)

Due **Fri 18 Dec** on Nexus. Milestone 3 asks for two things:

1. **Push your progress to GitHub.** Done: `main` on github.com/26sarth-sketch/haggle-house is the version that is live.
2. **Test the game with at least 5 people and upload proof.** Only you can do this part. The game now helps you collect the proof.

Live game: **https://haggle-house.vercel.app**

---

## What the game records now

Each record below has no email, phone number or location. The only personal detail is the name the tester types. A nickname is fine.

| When | What is saved | Why it helps |
|---|---|---|
| Someone presses **Play** (or opens the Daily crate) | Their name, phone / tablet / computer, screen size, new or returning player | "User data when someone logs into your game" |
| Someone finishes a day | Day number, cash, deals made, auctions won, fakes bought and spotted | Shows how far each person got |
| Someone finishes a game | Win or lose, score, all the stats above | Shows who reached the end |
| Someone sends feedback | Stars (1 to 5), "Most fun part?", "Anything confusing or broken?", where they were in the game | The feedback itself |

The records are kept in the **haggle-house** Supabase database. To see them, open supabase.com → **haggle-house** → **Table Editor** and pick one of these ready-made tables:
- **m3_players**: who started playing, when (India time), on which device
- **m3_progress**: how far each person got, and who won
- **m3_feedback**: stars and answers

Screenshot these for your submission. (The **events** table underneath holds everything, including each AI decision.)

Players can give feedback in three places:
- the **💬 Rate us** button on the home screen, at any time
- a short pop-up on the evening screen after **day 1**, shown once
- the ⭐ button on the **game over** screen

After they press **Send**, a **thank-you card** shows their stars, their answers, the date and time. **Ask each tester to screenshot that card and send it to you.** That screenshot is proof on its own, even with no database.

---

## Step 1: Send this message to your testers

Copy and paste it into WhatsApp:

> Hi! I made a mobile game for my AI hackathon at Mesa: **Haggle House**. You run a pawn shop, bid at storage auctions and haggle with AI customers (some of them lie!).
>
> Could you play for 5–10 minutes and tell me honestly what you think? Open it on your phone: https://haggle-house.vercel.app
>
> 1. Type your name (a nickname is fine) and press Play.
> 2. Play at least one full day.
> 3. Tap **Send** on the feedback pop-up (or **💬 Rate us** on the home screen).
> 4. Screenshot the thank-you card and send it to me.
>
> Bonus: a screen recording while you play would help a lot. Thank you!

Pick 5 or more people who have **not** seen the game before. Classmates from other teams, family and friends all count.

---

## Step 2: How to screen-record on a phone

**iPhone**
1. Open **Settings → Control Centre** and add **Screen Recording** (on newer iPhones, swipe down from the top-right corner, tap **+**, then **Add a Control → Screen Recording**).
2. Swipe down from the top-right corner and tap the **record button** ⏺. Recording starts after 3 seconds.
3. To stop, tap the red bar or time at the top, then **Stop**. The video is saved in **Photos**.

**Android (Samsung, OnePlus, Pixel and others)**
1. Swipe down twice from the top to open **Quick Settings**.
2. Tap **Screen recorder** (if it's missing, tap the pencil ✏️ and drag it in).
3. Choose **No sound** or **Media sounds**, tap **Start**. Stop it from the notification. The video is saved in **Gallery**.

Ask before you record someone, and ask before you put their name or video in your submission.

---

## Step 3: Watch at least one person play

Sit next to one or two testers and **don't help them**. Write down:
- where they got stuck or asked "what do I do?"
- what made them smile or say "oh!"
- whether they understood that customers can lie

This is often the most useful feedback, and a photo of someone playing is also valid proof.

---

## Step 4: Fill in this table (only with what your testers really said)

| # | Tester (name or nickname) | Date | Phone | How far they got | Stars | Most fun part | Confusing or broken | Proof (file name) |
|---|---|---|---|---|---|---|---|---|
| 1 | | | | | | | | |
| 2 | | | | | | | | |
| 3 | | | | | | | | |
| 4 | | | | | | | | |
| 5 | | | | | | | | |

---

## Step 5: What you changed because of the feedback

Milestone 3 is the "1st cut", so graders like to see that you listened. Write 2–3 lines like this, using your own findings:

- "**3 out of 5** testers didn't know they could … , so we …"

Bring these findings back to the chat and we can fix the top problems before the final submission on Fri 18 Dec, 11:59 PM.

---

## Step 6: What to upload on Nexus

Make one Google Doc (or PDF) with:
1. The live link and the GitHub link.
2. The filled-in table from Step 4.
3. At least 5 thank-you card screenshots (or chat screenshots of their feedback).
4. 1–2 screen recordings: upload them to Google Drive, set sharing to **Anyone with the link**, and paste the link.
5. A screenshot of the player data (the database table, if it's set up).
6. Your "What we changed" lines from Step 5.

Then press **Submit assignment** on the Milestone 3 page.
