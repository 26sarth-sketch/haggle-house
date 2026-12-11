"use client";
// THE FRONTEND: everything the player sees and taps on their phone.
// It never knows the secret values; it only shows what the server sends back.
import { useEffect, useMemo, useRef, useState } from "react";

// ---------- Types matching the server's responses ----------
interface PublicCustomer {
  id: string;
  role: "seller" | "buyer";
  name: string;
  emoji: string;
  tagline: string;
  patience: number;
  item?: { name: string; emoji: string; category: string; visibleClue: string; hiddenClue: string };
  askPrice?: number;
  token: string;
}
interface TraceStep { tool: string; note: string }
interface PlanInfo { day: number; news: string; reasoning: string; source: "gemini" | "fallback"; patience: number; trace: TraceStep[]; error: string | null }
interface ShelfItem { token: string; name: string; emoji: string; category: string; paid: number; isFake: boolean; trueValue: number }
interface ChatLine { who: "player" | "customer"; text: string }
interface AIInfo { reasoning: string; trace: TraceStep[]; source: "gemini" | "fallback"; model?: string; ms?: number; corrected?: string | null; error?: string | null; hidden?: boolean }
interface HaggleRecord { role: "seller" | "buyer"; category: string; openingPct: number; rounds: number; outcome: "deal" | "walk" | "pass"; inspected: boolean; boughtFake: boolean }

interface Haggle {
  customer: PublicCustomer;
  item: { name: string; emoji: string; category: string; visibleClue: string; hiddenClue: string };
  shelfItem?: ShelfItem; // when the customer is a buyer
  standing: number;
  firstStanding: number;
  stateToken?: string;
  round: number;
  transcript: ChatLine[];
  inspected: boolean;
  done: boolean;
  firstOffer?: number;
}

type Screen = "welcome" | "loading" | "dayIntro" | "shop" | "dayEnd" | "gameOver";

const START_CASH = 5000;
const MAX_STRIKES = 3;
const FAKE_SPOTTED_BONUS = 150;
const QUICK_DEAL_BONUS = 50;
const round10 = (n: number) => Math.max(10, Math.round(n / 10) * 10);
const fmt = (n: number) => Math.round(n).toLocaleString("en-IN");
// Demo mode (add ?demo=1 to the URL) shows the AI's full reasoning live, for the Loom walkthrough.
const isDemo = () => typeof window !== "undefined" && new URLSearchParams(window.location.search).get("demo") === "1";

async function post<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
  return json as T;
}

export default function Game() {
  // ---------- Player and game state ----------
  const [screen, setScreen] = useState<Screen>("welcome");
  const [player, setPlayer] = useState("");
  const [sessionId, setSessionId] = useState("");
  const [seed, setSeed] = useState("");
  const [day, setDay] = useState(1);
  const [cash, setCash] = useState(START_CASH);
  const [strikes, setStrikes] = useState(0);
  const [bonus, setBonus] = useState(0);
  const [shelf, setShelf] = useState<ShelfItem[]>([]);
  const [stats, setStats] = useState({ fakesBought: 0, fakesSpotted: 0, deals: 0 });
  const [plan, setPlan] = useState<PlanInfo | null>(null);
  const [customers, setCustomers] = useState<PublicCustomer[]>([]);
  const [idx, setIdx] = useState(0);
  const [haggle, setHaggle] = useState<Haggle | null>(null);
  const [offer, setOffer] = useState(0);
  const [busy, setBusy] = useState(false);
  const [ai, setAi] = useState<AIInfo | null>(null);
  const [showThinking, setShowThinking] = useState(true);
  const [toast, setToast] = useState<{ text: string; tone: "good" | "bad" | "info" } | null>(null);
  const [shake, setShake] = useState(false);
  const [best, setBest] = useState(0);
  const [won, setWon] = useState(false);
  const [finalScore, setFinalScore] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const historyRef = useRef<HaggleRecord[]>([]);

  useEffect(() => {
    setBest(Number(localStorage.getItem("hh_best") || 0));
    setPlayer(localStorage.getItem("hh_name") || "");
    try { historyRef.current = JSON.parse(localStorage.getItem("hh_history") || "[]"); } catch { historyRef.current = []; }
  }, []);

  const profit = cash - START_CASH;
  const score = profit + bonus;

  function flash(text: string, tone: "good" | "bad" | "info" = "info") {
    setToast({ text, tone });
    setTimeout(() => setToast(null), 2600);
  }
  function remember(rec: HaggleRecord) {
    historyRef.current = [...historyRef.current, rec].slice(-30);
    localStorage.setItem("hh_history", JSON.stringify(historyRef.current));
  }

  // ---------- Starting a game and a day ----------
  async function startGame() {
    const name = player.trim().slice(0, 24) || "Shop owner";
    localStorage.setItem("hh_name", name);
    setPlayer(name);
    const sid = crypto.randomUUID();
    setSessionId(sid);
    const s = Math.random().toString(36).slice(2);
    setSeed(s);
    setDay(1); setCash(START_CASH); setStrikes(0); setBonus(0); setShelf([]);
    setStats({ fakesBought: 0, fakesSpotted: 0, deals: 0 });
    await loadDay(1, s, sid, name, { cash: START_CASH, profit: 0, strikes: 0, fakesBought: 0, fakesSpotted: 0, deals: 0 });
  }

  async function loadDay(d: number, s = seed, sid = sessionId, name = player, perf?: Record<string, number>) {
    setScreen("loading");
    setErrorMsg("");
    try {
      const res = await post<{ plan: PlanInfo; customers: PublicCustomer[] }>("/api/day", {
        day: d, seed: s, sessionId: sid, player: name,
        perf: perf ?? { cash, profit, strikes, ...stats },
        history: historyRef.current,
      });
      setPlan(res.plan);
      setCustomers(res.customers);
      setIdx(-1);
      setDay(d);
      setScreen("dayIntro");
    } catch (e) {
      setErrorMsg(e instanceof Error ? e.message : "Could not load the day");
      setScreen("welcome");
    }
  }

  // ---------- Customers walking in ----------
  async function nextCustomer(from = idx, currentShelf = shelf) {
    setAi(null);
    let i = from + 1;
    while (i < customers.length) {
      const c = customers[i];
      if (c.role === "buyer" && currentShelf.length === 0) {
        flash(`${c.name} browsed, but your shelf is empty.`, "info");
        i++;
        continue;
      }
      break;
    }
    setIdx(i);
    if (i >= customers.length) {
      setHaggle(null);
      endDay(currentShelf);
      return;
    }
    const c = customers[i];
    if (c.role === "seller") {
      setHaggle({
        customer: c, item: c.item!, standing: c.askPrice!, firstStanding: c.askPrice!, round: 0,
        transcript: [{ who: "customer", text: `I've got a ${c.item!.name} for you. I'm asking ${fmt(c.askPrice!)} coins.` }],
        inspected: false, done: false,
      });
      setOffer(Math.min(cashRef(), round10(c.askPrice! * 0.5)));
    } else {
      // Buyer: they want the most valuable-looking item on your shelf.
      const item = [...currentShelf].sort((a, b) => b.paid - a.paid)[0];
      setBusy(true);
      try {
        const res = await post<{ standing: number; reply: string; stateToken: string }>("/api/customer", {
          mode: "open", token: c.token, itemToken: item.token, sessionId, player, day,
        });
        setHaggle({
          customer: c, shelfItem: item,
          item: { name: item.name, emoji: item.emoji, category: item.category, visibleClue: `You paid ${fmt(item.paid)}`, hiddenClue: "" },
          standing: res.standing, firstStanding: res.standing, stateToken: res.stateToken, round: 0,
          transcript: [{ who: "customer", text: `I'd like your ${item.name}. I'll give you ${fmt(res.standing)} coins.` }],
          inspected: true, done: false,
        });
        setOffer(round10(Math.max(res.standing * 1.5, item.paid * 1.3)));
      } catch (e) {
        flash(e instanceof Error ? e.message : "Something went wrong", "bad");
      } finally {
        setBusy(false);
      }
    }
  }
  const cashRefValue = useRef(cash);
  cashRefValue.current = cash;
  const cashRef = () => cashRefValue.current;

  // ---------- Player actions ----------
  function inspect() {
    if (!haggle || haggle.inspected) return;
    setHaggle({ ...haggle, inspected: true, transcript: [...haggle.transcript, { who: "player", text: "🔍 *inspects the item closely*" }] });
  }

  async function makeOffer() {
    if (!haggle || haggle.done || busy) return;
    const isSeller = haggle.customer.role === "seller";
    if (isSeller && offer > cash) { flash("You don't have that much cash.", "bad"); return; }
    const myLine = isSeller ? `I'll give you ${fmt(offer)}.` : `I want ${fmt(offer)} for it.`;
    const transcript = [...haggle.transcript, { who: "player" as const, text: myLine }];
    const firstOffer = haggle.firstOffer ?? offer;
    setHaggle({ ...haggle, transcript, firstOffer });
    setBusy(true);
    try {
      const res = await post<{
        action: "accept" | "counter" | "walk"; price: number; reply: string; reasoning: string; trace: TraceStep[]; hidden?: boolean;
        source: "gemini" | "fallback"; model: string; ms: number; corrected: string | null; error: string | null;
        round: number; stateToken: string; reveal?: { isFake: boolean; trueValue: number; name: string }; itemToken?: string;
      }>("/api/customer", {
        mode: "offer", token: haggle.customer.token, itemToken: haggle.shelfItem?.token, stateToken: haggle.stateToken,
        offer, inspected: haggle.inspected, history: historyRef.current, transcript, sessionId, player, day, demo: isDemo(),
      });
      setAi({ reasoning: res.reasoning, trace: res.trace, source: res.source, model: res.model, ms: res.ms, corrected: res.corrected, error: res.error, hidden: res.hidden });
      const t2 = [...transcript, { who: "customer" as const, text: res.reply }];
      const record = (outcome: HaggleRecord["outcome"], boughtFake = false) =>
        remember({
          role: haggle.customer.role, category: haggle.item.category,
          openingPct: Math.round((firstOffer / haggle.firstStanding) * 100), rounds: res.round,
          outcome, inspected: haggle.inspected, boughtFake,
        });

      if (res.action === "counter") {
        setHaggle({ ...haggle, transcript: t2, firstOffer, standing: res.price, stateToken: res.stateToken, round: res.round });
        return;
      }
      setHaggle({ ...haggle, transcript: t2, firstOffer, stateToken: res.stateToken, round: res.round, done: true });

      if (res.action === "walk") {
        record("walk");
        flash(`${haggle.customer.name} walked out!`, "info");
        return;
      }
      // Deal!
      const quick = res.round <= 2 ? QUICK_DEAL_BONUS : 0;
      if (quick) setBonus((b) => b + quick);
      setStats((s) => ({ ...s, deals: s.deals + 1 }));
      if (isSeller && res.reveal && res.itemToken) {
        const newCash = cash - res.price;
        setCash(newCash);
        const item: ShelfItem = {
          token: res.itemToken, name: haggle.item.name, emoji: haggle.item.emoji, category: haggle.item.category,
          paid: res.price, isFake: res.reveal.isFake, trueValue: res.reveal.trueValue,
        };
        setShelf((sh) => [...sh, item]);
        record("deal", res.reveal.isFake);
        if (res.reveal.isFake) {
          const ns = strikes + 1;
          setStrikes(ns);
          setStats((s) => ({ ...s, fakesBought: s.fakesBought + 1 }));
          setShake(true); setTimeout(() => setShake(false), 600);
          flash(`Appraiser: it's FAKE! Only worth ${fmt(res.reveal.trueValue)}. Strike ${ns}!`, "bad");
          if (ns >= MAX_STRIKES) setTimeout(() => finishGame(false, newCash), 1200);
        } else {
          flash(`Appraiser: genuine! Worth about ${fmt(res.reveal.trueValue)}.${quick ? ` +${quick} quick-deal bonus` : ""}`, "good");
        }
      } else if (!isSeller && haggle.shelfItem) {
        setCash((c) => c + res.price);
        const gain = res.price - haggle.shelfItem.paid;
        setShelf((sh) => sh.filter((s) => s.token !== haggle.shelfItem!.token));
        record("deal");
        flash(`Sold for ${fmt(res.price)} (${gain >= 0 ? "+" : ""}${fmt(gain)} profit)`, gain >= 0 ? "good" : "bad");
      }
    } catch (e) {
      flash(e instanceof Error ? e.message : "Something went wrong", "bad");
    } finally {
      setBusy(false);
    }
  }

  async function passCustomer() {
    if (!haggle || busy) return;
    if (haggle.done) { nextCustomer(); return; }
    if (haggle.customer.role === "seller") {
      setBusy(true);
      try {
        const res = await post<{ reveal: { isFake: boolean; trueValue: number } }>("/api/customer", {
          mode: "pass", token: haggle.customer.token, sessionId, player, day,
        });
        remember({ role: "seller", category: haggle.item.category, openingPct: haggle.firstOffer ? Math.round((haggle.firstOffer / haggle.firstStanding) * 100) : 0, rounds: haggle.round, outcome: "pass", inspected: haggle.inspected, boughtFake: false });
        if (res.reveal.isFake) {
          setBonus((b) => b + FAKE_SPOTTED_BONUS);
          setStats((s) => ({ ...s, fakesSpotted: s.fakesSpotted + 1 }));
          flash(`Good call! It was a fake. +${FAKE_SPOTTED_BONUS} bonus`, "good");
        } else {
          flash("You passed. (It was genuine.)", "info");
        }
      } catch (e) {
        flash(e instanceof Error ? e.message : "Something went wrong", "bad");
      } finally {
        setBusy(false);
      }
    }
    nextCustomer();
  }

  // ---------- Ending a day and the game ----------
  function endDay(currentShelf: ShelfItem[]) {
    if (cashRef() <= 0 && currentShelf.length === 0) { finishGame(false, cashRef()); return; }
    if (day >= 3) {
      // Unsold items are sold to a wholesaler at half of what you paid.
      const liquidation = currentShelf.reduce((sum, s) => sum + Math.round(s.paid * 0.5), 0);
      const finalCash = cashRef() + liquidation;
      setCash(finalCash);
      setShelf([]);
      finishGame(finalCash > START_CASH, finalCash);
      return;
    }
    setScreen("dayEnd");
  }

  function finishGame(didWin: boolean, finalCash: number) {
    const s = finalCash - START_CASH + bonus;
    setWon(didWin);
    setFinalScore(s);
    if (s > best) { localStorage.setItem("hh_best", String(s)); setBest(s); }
    setScreen("gameOver");
    post("/api/log", {
      kind: "session_end", player, sessionId,
      data: { won: didWin, dayReached: day, score: s, finalCash, strikes, ...stats },
    }).catch(() => {});
  }

  // ---------- Rendering ----------
  const hearts = (
    <span className="tracking-tight" aria-label={`${MAX_STRIKES - strikes} lives left`}>
      {Array.from({ length: MAX_STRIKES }, (_, i) => (i < MAX_STRIKES - strikes ? "❤️" : "🖤")).join("")}
    </span>
  );

  return (
    <main className="min-h-dvh bg-[#2a1d14] text-amber-50 flex justify-center">
      <div className={`w-full max-w-md px-4 py-5 flex flex-col gap-4 ${shake ? "animate-shake" : ""}`}>
        {screen === "welcome" && <Welcome player={player} setPlayer={setPlayer} best={best} onStart={startGame} error={errorMsg} />}

        {screen === "loading" && (
          <div className="flex-1 flex flex-col items-center justify-center gap-3 py-24">
            <div className="text-5xl animate-bounce">🏪</div>
            <p className="text-amber-200">The Market Master is planning your day…</p>
          </div>
        )}

        {screen === "dayIntro" && plan && (
          <div className="flex flex-col gap-4 py-6">
            <p className="text-amber-300 text-sm uppercase tracking-widest">Day {plan.day} of 3</p>
            <h2 className="text-3xl font-bold">{["", "Opening day", "Getting busy", "Forgery season"][plan.day]}</h2>
            <div className="rounded-2xl bg-amber-50 text-stone-900 p-4">
              <p className="text-xs font-semibold text-stone-500">📰 MARKET NEWS</p>
              <p className="text-lg font-semibold leading-snug">{plan.news}</p>
            </div>
            <ThinkingPanel
              title="Market Master (adaptive difficulty)"
              info={{ reasoning: plan.reasoning, trace: plan.trace, source: plan.source, error: plan.error }}
              open={showThinking} setOpen={setShowThinking}
            />
            <p className="text-sm text-amber-200">Customers today are patient for about {plan.patience} offers. {plan.day === 3 ? "Watch out for forgeries!" : ""}</p>
            <button className="btn-primary" onClick={() => { setScreen("shop"); nextCustomer(-1, shelf); }}>Open the shop</button>
          </div>
        )}

        {screen === "shop" && (
          <>
            <header className="flex items-center justify-between text-sm">
              <span className="rounded-full bg-amber-900/60 px-3 py-1">Day {day} · Customer {Math.min(idx + 1, customers.length)}/{customers.length}</span>
              {hearts}
            </header>
            <div className="grid grid-cols-3 gap-2 text-center">
              <Stat label="Cash" value={fmt(cash)} />
              <Stat label="Profit" value={`${profit >= 0 ? "+" : ""}${fmt(profit)}`} tone={profit >= 0 ? "good" : "bad"} />
              <Stat label="Score" value={fmt(score)} />
            </div>

            {haggle ? (
              <HaggleView
                haggle={haggle} offer={offer} setOffer={setOffer} cash={cash} busy={busy}
                onInspect={inspect} onOffer={makeOffer} onPass={passCustomer}
              />
            ) : (
              <div className="py-16 text-center text-amber-200">{busy ? "A customer is walking in…" : "…"}</div>
            )}

            {ai && <ThinkingPanel title={`${haggle?.customer.name ?? "Customer"} is thinking`} info={ai} open={showThinking} setOpen={setShowThinking} />}

            <Shelf shelf={shelf} />
          </>
        )}

        {screen === "dayEnd" && (
          <div className="flex flex-col gap-4 py-6">
            <h2 className="text-3xl font-bold">Day {day} closed 🌙</h2>
            <div className="grid grid-cols-2 gap-2">
              <Stat label="Cash" value={fmt(cash)} />
              <Stat label="Profit" value={`${profit >= 0 ? "+" : ""}${fmt(profit)}`} tone={profit >= 0 ? "good" : "bad"} />
              <Stat label="Strikes" value={`${strikes}/${MAX_STRIKES}`} tone={strikes ? "bad" : "good"} />
              <Stat label="Items on shelf" value={String(shelf.length)} />
            </div>
            <p className="text-amber-200 text-sm">Tomorrow will be harder. The Market Master is watching how you play.</p>
            <button className="btn-primary" onClick={() => loadDay(day + 1)}>Start Day {day + 1}</button>
          </div>
        )}

        {screen === "gameOver" && (
          <GameOver won={won} score={finalScore} best={best} stats={stats} strikes={strikes} player={player} sessionId={sessionId} onReplay={startGame} onHome={() => setScreen("welcome")} />
        )}

        {toast && (
          <div className={`fixed left-1/2 -translate-x-1/2 bottom-6 z-50 max-w-sm w-[90%] rounded-xl px-4 py-3 text-sm font-semibold shadow-lg animate-pop ${toast.tone === "good" ? "bg-emerald-500 text-emerald-950" : toast.tone === "bad" ? "bg-rose-500 text-rose-950" : "bg-amber-200 text-stone-900"}`}>
            {toast.text}
          </div>
        )}
      </div>
    </main>
  );
}

// ---------- Small components ----------
function Stat({ label, value, tone }: { label: string; value: string; tone?: "good" | "bad" }) {
  return (
    <div className="rounded-xl bg-amber-950/60 border border-amber-800/50 px-2 py-2">
      <div className="text-[11px] text-amber-300">{label}</div>
      <div className={`text-lg font-bold ${tone === "good" ? "text-emerald-300" : tone === "bad" ? "text-rose-300" : ""}`}>{value}</div>
    </div>
  );
}

function Welcome({ player, setPlayer, best, onStart, error }: { player: string; setPlayer: (s: string) => void; best: number; onStart: () => void; error: string }) {
  return (
    <div className="flex flex-col gap-4 py-4">
      <div className="text-center">
        <div className="text-6xl">🏪</div>
        <h1 className="text-4xl font-black tracking-tight mt-2">Haggle House</h1>
        <p className="text-amber-200 mt-1">Buy low. Sell high. Don&apos;t get conned.</p>
      </div>
      <div className="rounded-2xl bg-amber-50 text-stone-900 p-4 text-sm leading-relaxed">
        <p className="font-semibold mb-1">📜 The story</p>
        <p>Your uncle left you his dusty pawn shop and 5,000 coins. Every customer is an AI with their own personality, and some of them are con artists selling fakes. Survive 3 days and make a profit.</p>
        <p className="font-semibold mt-3 mb-1">🎯 How to play</p>
        <ul className="list-disc pl-5 space-y-1">
          <li><b>Sellers</b> bring items. Tap <b>🔍 Inspect</b> for a clue, slide to your price, tap <b>Offer</b>. Or <b>Pass</b>.</li>
          <li><b>Buyers</b> want items from your shelf. Slide to your asking price and tap <b>Ask</b>.</li>
          <li>Customers only tolerate a few offers before walking out.</li>
        </ul>
        <p className="font-semibold mt-3 mb-1">❤️ Lives, scoring and winning</p>
        <ul className="list-disc pl-5 space-y-1">
          <li>3 lives. Buying a fake costs a life. Lose all 3 and the shop closes.</li>
          <li>Score = profit + {FAKE_SPOTTED_BONUS} for each fake you pass on + {QUICK_DEAL_BONUS} for deals closed in 2 offers.</li>
          <li><b>Win:</b> finish Day 3 in profit. Each day is harder than the last.</li>
        </ul>
      </div>
      <label className="text-sm text-amber-200">Your name (for the leaderboard and feedback)</label>
      <input className="rounded-xl px-4 py-3 text-stone-900 text-lg" placeholder="e.g. Sarth" value={player} maxLength={24} onChange={(e) => setPlayer(e.target.value)} />
      {error && <p className="text-rose-300 text-sm">{error}</p>}
      <button className="btn-primary" onClick={onStart}>Open the shop</button>
      {best > 0 && <p className="text-center text-amber-300 text-sm">🏆 Your best score: {fmt(best)}</p>}
      <p className="text-center text-[11px] text-amber-400/70">Educational game. Fake in-game coins only, no real money.</p>
    </div>
  );
}

function HaggleView({ haggle, offer, setOffer, cash, busy, onInspect, onOffer, onPass }: {
  haggle: Haggle; offer: number; setOffer: (n: number) => void; cash: number; busy: boolean;
  onInspect: () => void; onOffer: () => void; onPass: () => void;
}) {
  const isSeller = haggle.customer.role === "seller";
  const patienceLeft = Math.max(0, haggle.customer.patience - haggle.round);
  const chatRef = useRef<HTMLDivElement>(null);
  useEffect(() => { chatRef.current?.scrollTo({ top: chatRef.current.scrollHeight, behavior: "smooth" }); }, [haggle.transcript.length, busy]);

  const [min, max] = useMemo(() => {
    if (isSeller) return [round10(haggle.firstStanding * 0.1), Math.max(round10(haggle.firstStanding * 0.1) + 10, Math.min(cash, haggle.standing))];
    const base = Math.max(haggle.standing, haggle.shelfItem?.paid ?? haggle.standing);
    return [haggle.standing, round10(base * 3)];
  }, [isSeller, haggle.firstStanding, haggle.standing, haggle.shelfItem?.paid, cash]);

  return (
    <section className="rounded-3xl bg-amber-50 text-stone-900 p-4 flex flex-col gap-3 animate-pop">
      <div className="flex items-center gap-3">
        <div className="text-4xl">{haggle.customer.emoji}</div>
        <div className="flex-1">
          <p className="font-bold leading-tight">{haggle.customer.name}</p>
          <p className="text-xs text-stone-500">{haggle.customer.tagline}</p>
        </div>
        <span className={`text-[11px] font-semibold rounded-full px-2 py-1 ${isSeller ? "bg-sky-100 text-sky-800" : "bg-violet-100 text-violet-800"}`}>{isSeller ? "SELLING" : "BUYING"}</span>
      </div>

      <div className="flex items-center gap-3 rounded-2xl bg-white p-3 border border-stone-200">
        <div className="text-5xl">{haggle.item.emoji}</div>
        <div className="flex-1">
          <p className="font-semibold leading-tight">{haggle.item.name}</p>
          <p className="text-sm text-stone-600">{isSeller ? "Asking" : "Their bid"}: <b>{fmt(haggle.standing)}</b></p>
          <div className="flex flex-wrap gap-1 mt-1">
            <span className="text-[11px] rounded-full bg-stone-100 px-2 py-0.5">{haggle.item.visibleClue}</span>
            {isSeller && (haggle.inspected
              ? <span className="text-[11px] rounded-full bg-amber-100 text-amber-900 px-2 py-0.5">🔍 {haggle.item.hiddenClue}</span>
              : <span className="text-[11px] rounded-full bg-stone-100 text-stone-400 px-2 py-0.5">Inspect to find a clue</span>)}
          </div>
        </div>
      </div>

      <div ref={chatRef} className="max-h-44 overflow-y-auto flex flex-col gap-2 pr-1">
        {haggle.transcript.map((l, i) => (
          <div key={i} className={`rounded-2xl px-3 py-2 text-sm max-w-[85%] ${l.who === "customer" ? "bg-stone-100 self-start" : "bg-amber-400 self-end"}`}>{l.text}</div>
        ))}
        {busy && <div className="rounded-2xl px-3 py-2 text-sm bg-stone-100 self-start animate-pulse">{haggle.customer.emoji} thinking…</div>}
      </div>

      {!haggle.done ? (
        <>
          <div className="flex items-center justify-between text-xs text-stone-500">
            <span>Patience: {"🟢".repeat(patienceLeft)}{"⚪".repeat(Math.max(0, haggle.customer.patience - patienceLeft))}</span>
            <span>{isSeller ? `You have ${fmt(cash)}` : `You paid ${fmt(haggle.shelfItem?.paid ?? 0)}`}</span>
          </div>
          <div className="flex items-center gap-3">
            <input type="range" className="flex-1 accent-amber-600 h-8" min={min} max={max} step={10} value={Math.min(max, Math.max(min, offer))} onChange={(e) => setOffer(Number(e.target.value))} aria-label="Your price" />
            <span className="text-xl font-black w-20 text-right">{fmt(Math.min(max, Math.max(min, offer)))}</span>
          </div>
          <div className="grid grid-cols-3 gap-2">
            {isSeller
              ? <button className="btn-secondary" disabled={haggle.inspected || busy} onClick={onInspect}>🔍 Inspect</button>
              : <button className="btn-secondary" disabled={busy} onClick={() => setOffer(haggle.standing)}>Match bid</button>}
            <button className="btn-go" disabled={busy} onClick={() => { setOffer(Math.min(max, Math.max(min, offer))); onOffer(); }}>{isSeller ? "Offer" : "Ask"}</button>
            <button className="btn-secondary" disabled={busy} onClick={onPass}>{isSeller ? "Pass" : "Refuse"}</button>
          </div>
        </>
      ) : (
        <button className="btn-primary" onClick={onPass}>Next customer →</button>
      )}
    </section>
  );
}

function ThinkingPanel({ title, info, open, setOpen }: { title: string; info: AIInfo; open: boolean; setOpen: (b: boolean) => void }) {
  return (
    <div className="rounded-2xl bg-sky-950/70 border border-sky-800/60 p-3 text-sm">
      <button className="w-full flex items-center justify-between text-left" onClick={() => setOpen(!open)}>
        <span className="font-semibold text-sky-200">🧠 {title}</span>
        <span className="text-xs text-sky-300">{open ? "Hide" : "Show"}</span>
      </button>
      {open && (
        <div className="mt-2 flex flex-col gap-2 text-sky-100">
          {info.trace?.length > 0 && (
            <ol className="flex flex-col gap-1">
              {info.trace.map((t, i) => (
                <li key={i} className="text-xs"><span className="font-mono text-sky-300">{t.tool}</span> → {t.note}</li>
              ))}
            </ol>
          )}
          {info.reasoning && <p className="italic">&ldquo;{info.reasoning}&rdquo;</p>}
          {info.hidden && <p className="text-xs text-sky-300">🔒 Their private reasoning is revealed when the haggle ends.</p>}
          <p className="text-[11px] text-sky-300">
            {info.source === "gemini"
              ? `Decided by Gemini agent${info.model ? ` (${info.model})` : ""}${info.ms ? ` in ${(info.ms / 1000).toFixed(1)}s` : ""}`
              : `Backup rules used${info.error ? `: ${info.error}` : ""}`}
            {info.corrected ? ` · Rule check: ${info.corrected}` : ""}
          </p>
        </div>
      )}
    </div>
  );
}

function Shelf({ shelf }: { shelf: ShelfItem[] }) {
  return (
    <div className="rounded-2xl bg-amber-950/60 border border-amber-800/50 p-3">
      <p className="text-xs text-amber-300 mb-2">🗄️ Your shelf ({shelf.length})</p>
      {shelf.length === 0 ? <p className="text-sm text-amber-200/70">Empty. Buy something to sell later.</p> : (
        <div className="flex flex-wrap gap-2">
          {shelf.map((s) => (
            <span key={s.token} className={`text-xs rounded-full px-2 py-1 ${s.isFake ? "bg-rose-900/60 text-rose-200" : "bg-amber-800/60"}`}>
              {s.emoji} {s.name} · paid {fmt(s.paid)}{s.isFake ? " · FAKE" : ""}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

function GameOver({ won, score, best, stats, strikes, player, sessionId, onReplay, onHome }: {
  won: boolean; score: number; best: number; stats: { fakesBought: number; fakesSpotted: number; deals: number }; strikes: number;
  player: string; sessionId: string; onReplay: () => void; onHome: () => void;
}) {
  const [rating, setRating] = useState(0);
  const [fun, setFun] = useState("");
  const [issue, setIssue] = useState("");
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");

  async function send() {
    if (!rating) { setErr("Pick a rating first"); return; }
    setErr("");
    try {
      await post("/api/log", { kind: "feedback", player, sessionId, data: { rating, fun: fun.slice(0, 500), issue: issue.slice(0, 500), won, score } });
      setSent(true);
    } catch { setErr("Couldn't send. Try again."); }
  }

  return (
    <div className="flex flex-col gap-4 py-6">
      <div className="text-center">
        <div className="text-6xl">{won ? "🏆" : strikes >= MAX_STRIKES ? "🚔" : "📉"}</div>
        <h2 className="text-3xl font-black mt-2">{won ? "You saved the shop!" : strikes >= MAX_STRIKES ? "Shop closed: too many fakes" : "The shop went under"}</h2>
        <p className="text-amber-200 mt-1">Final score: <b className="text-amber-50 text-xl">{fmt(score)}</b></p>
        <p className="text-amber-300 text-sm">🏆 Best score: {fmt(best)}</p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Stat label="Deals" value={String(stats.deals)} />
        <Stat label="Fakes spotted" value={String(stats.fakesSpotted)} tone="good" />
        <Stat label="Fakes bought" value={String(stats.fakesBought)} tone={stats.fakesBought ? "bad" : undefined} />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn-primary" onClick={onReplay}>Play again</button>
        <button className="btn-secondary !bg-amber-900/60 !text-amber-50" onClick={onHome}>Home</button>
      </div>

      <div className="rounded-2xl bg-amber-50 text-stone-900 p-4 flex flex-col gap-2">
        <p className="font-semibold">Quick feedback (helps me improve the game)</p>
        {sent ? <p className="text-emerald-700">Thanks, feedback sent!</p> : (
          <>
            <div className="flex gap-1" role="radiogroup" aria-label="Rating">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} onClick={() => { setRating(n); setErr(""); }} className={`text-2xl ${n <= rating ? "" : "opacity-30"}`} aria-label={`${n} stars`}>⭐</button>
              ))}
            </div>
            <textarea className="rounded-lg border border-stone-300 p-2 text-sm" rows={2} placeholder="What was most fun?" value={fun} onChange={(e) => setFun(e.target.value)} />
            <textarea className="rounded-lg border border-stone-300 p-2 text-sm" rows={2} placeholder="Anything confusing or broken?" value={issue} onChange={(e) => setIssue(e.target.value)} />
            {err && <p className="text-rose-600 text-sm">{err}</p>}
            <button className="btn-go" onClick={send}>Send feedback</button>
          </>
        )}
      </div>
    </div>
  );
}
