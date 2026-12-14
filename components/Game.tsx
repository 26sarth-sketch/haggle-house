"use client";
// THE FRONTEND: everything the player sees and taps on their phone.
// It never knows the secret values; it only shows what the server sends back.
import { useEffect, useMemo, useRef, useState } from "react";
import { ItemArt, itemFile } from "./Art";
import { LuckyWheel, PowerBar, POWER_INFO, START_POWERS, randomPower, type PowerKey, type Powers, type Prize } from "./Powers";
import Face, { type Mood } from "./Face";
import Auction, { type LotResult } from "./Auction";
import Tutorial from "./Tutorial";
import DailyResult, { dailyShare } from "./DailyResult";
import ShareCard, { type ShareData } from "./ui/ShareCard";
import { Overlay, Panel } from "./ui/Popup";
import { RarityGlow } from "./ui/CrateReveal";
import { DEFAULT_LOOK, LookContext, StylePicker, loadLook, saveLook, styleOf, unlockedBetween, type Look } from "./Cosmetics";
import { addRun, dailyNumber, loadBoard, loadDaily, saveDaily, untilNextDaily, type DailyOutcome, type DailySave, type Run } from "@/lib/progress";
import Backdrop, { type Place } from "./ui/Backdrop";
import ShopInterior from "./ui/ShopInterior";
import { buzz } from "@/lib/haptics";
import { loadMusic, loadMuted, setMuted as saveMuted, setMusic as saveMusic, sfx, startMusic } from "@/lib/sound";
import { DEFAULT_SPEED, SPEEDS, SPEED_ORDER, loadSpeed, saveSpeed, type Speed } from "@/lib/pacing";
import { RARITY_LABEL, rarityFor } from "@/lib/rarity";
import Workbench, { type BenchItem } from "./Workbench";
import Missions from "./Missions";
import Album from "./Album";
import { ALBUM_SIZE, albumPerks, collect, loadAlbum } from "@/lib/album";
import { MISSION_STARS, MISSION_XP, isDone, missionsFor, type Mission, type MissionEvent } from "@/lib/missions";
import type { Grade } from "@/lib/game/restore";
import { LEVELS, levelFor, levelProgress, nextLevel, xpForGame, type ShopLevel, type XpBreakdown } from "@/lib/levels";

// ---------- Types matching the server's responses ----------
interface PublicCustomer {
  id: string;
  key: string;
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
interface ShelfItem { token: string; name: string; emoji: string; category: string; paid: number; isFake: boolean; trueValue: number; restored?: boolean }
interface ChatLine { who: "player" | "customer"; text: string }
interface AIInfo { reasoning: string; trace: TraceStep[]; source: "gemini" | "fallback"; model?: string; ms?: number; corrected?: string | null; error?: string | null; hidden?: boolean }
interface Reveal { emoji: string; name: string; fake: boolean; value: number; kind: "bought" | "passed" }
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
  outcome?: "deal" | "walk";
  xray?: boolean; // X-Ray result: true = fake
  charmed?: boolean;
  brag?: ShareData; // a share card, earned by a huge sale
}

type Screen = "tutorial" | "daily" | "dailyResult" | "welcome" | "loading" | "dayIntro" | "auction" | "bench" | "shop" | "dayEnd" | "gameOver";

const START_CASH = 5000;
const MAX_STRIKES = 3;
const FAKE_SPOTTED_BONUS = 150;
const BIG_SALE = 800; // profit on one sale that earns a share card
const DAILY_CASH = 8000;
const DAILY_XP = 100;
const DAILY_POWERS: Powers = { xray: 0, charm: 0, flash: 1, freeze: 1, read: 1 };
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
  const [stats, setStats] = useState({ fakesBought: 0, fakesSpotted: 0, deals: 0, auctionsWon: 0 });
  const [xp, setXp] = useState(0);
  const [startCash, setStartCash] = useState(START_CASH);
  const [xpGain, setXpGain] = useState<{ before: number; after: number; parts: XpBreakdown[] } | null>(null);
  const [plan, setPlan] = useState<PlanInfo | null>(null);
  const [customers, setCustomers] = useState<PublicCustomer[]>([]);
  const [idx, setIdx] = useState(0);
  const [haggle, setHaggle] = useState<Haggle | null>(null);
  const [offer, setOffer] = useState(0);
  const [busy, setBusy] = useState(false);
  const [ai, setAi] = useState<AIInfo | null>(null);
  const [showThinking, setShowThinking] = useState(false);
  const [reveal, setReveal] = useState<Reveal | null>(null);
  const [muted, setMutedState] = useState(false);
  const [toast, setToast] = useState<{ text: string; tone: "good" | "bad" | "info" } | null>(null);
  const [shake, setShake] = useState(false);
  const [best, setBest] = useState(0);
  const [won, setWon] = useState(false);
  const [finalScore, setFinalScore] = useState(0);
  const [errorMsg, setErrorMsg] = useState("");
  const historyRef = useRef<HaggleRecord[]>([]);
  const [powers, setPowers] = useState<Powers>(START_POWERS);
  const [streak, setStreak] = useState(0);
  const [spun, setSpun] = useState(false);
  const [comboPop, setComboPop] = useState<{ id: number; text: string; mult: number } | null>(null);
  const [streakPop, setStreakPop] = useState<string | null>(null);
  const [speed, setSpeedState] = useState<Speed>(DEFAULT_SPEED);
  const [look, setLook] = useState<Look>(DEFAULT_LOOK);
  const [board, setBoard] = useState<Run[]>([]);
  const [daily, setDaily] = useState<DailySave>({ last: null, streak: 0, best: 0 });
  const [dailyXp, setDailyXp] = useState(0);
  const [share, setShare] = useState<ShareData | null>(null);
  const [menu, setMenu] = useState<"board" | "styles" | "album" | null>(null);
  const [album, setAlbum] = useState<string[]>([]);
  const [missions, setMissionsState] = useState<Mission[]>([]);
  const missionsNow = useRef<Mission[]>([]); // always the newest, even inside delayed calls
  const missionsDone = useRef(0); // in this whole run
  const [notice, setNotice] = useState<{ id: number; title: string; text: string; art?: string } | null>(null);
  const notices = useRef<{ title: string; text: string; art?: string }[]>([]);
  const noticeOn = useRef(false);
  const afterTutorial = useRef<"play" | "home">("home");
  function setSpeed(s: Speed) { saveSpeed(s); setSpeedState(s); }

  // Saved progress lives in localStorage, which only exists after the page loads in the browser.
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading saved data once after hydration
    setBest(Number(localStorage.getItem("hh_best") || 0));
    setPlayer(localStorage.getItem("hh_name") || "");
    try { historyRef.current = JSON.parse(localStorage.getItem("hh_history") || "[]"); } catch { historyRef.current = []; }
    setShowThinking(isDemo());
    setMutedState(loadMuted()); setMusicState(loadMusic());
    setSpeedState(loadSpeed());
    setXp(Number(localStorage.getItem("hh_xp") || 0));
    setLook(loadLook()); setBoard(loadBoard()); setDaily(loadDaily()); setAlbum(loadAlbum());
  }, []);

  const profit = cash - startCash;
  const shopLevel = levelFor(xp);
  const score = profit + bonus;

  const [music, setMusicState] = useState(true);
  function toggleMusic() { saveMusic(!music); setMusicState(!music); sfx.tap(); }
  // Browsers only allow sound after a tap, so the music starts with the first one.
  useEffect(() => {
    const go = () => startMusic();
    window.addEventListener("pointerdown", go, { once: true });
    return () => window.removeEventListener("pointerdown", go);
  }, []);
  function toggleMute() { const m = !muted; saveMuted(m); setMutedState(m); if (!m) sfx.tap(); }
  // ---------- Missions and the collection ----------
  function setMissions(m: Mission[]) { missionsNow.current = m; setMissionsState(m); }
  // Good news slides in at the top, one card at a time.
  function tell(title: string, text: string, art?: string) {
    notices.current.push({ title, text, art });
    const next = () => {
      const n = notices.current.shift();
      noticeOn.current = !!n;
      setNotice(n ? { ...n, id: Date.now() } : null);
      if (n) { sfx.win(); setTimeout(next, 2800); }
    };
    if (!noticeOn.current) { noticeOn.current = true; setTimeout(next, 500); }
  }
  function track(event: MissionEvent) {
    const before = missionsNow.current;
    const after = before.map((m) => (m.event === event && !isDone(m) ? { ...m, count: m.count + 1 } : m));
    const finished = after.filter((m, i) => isDone(m) && !isDone(before[i]));
    setMissions(after);
    if (!finished.length) return;
    missionsDone.current += finished.length;
    setBonus((b) => b + MISSION_STARS * finished.length);
    finished.forEach((m) => tell("Mission done!", `${m.text}. +${MISSION_STARS} ⭐`));
    if (after.every(isDone)) { const k = randomPower(); addPower(k); tell("All three missions done!", `Free ${POWER_INFO[k].name} ${POWER_INFO[k].icon}`); }
  }
  function found(emojis: string[]) {
    const r = collect(emojis);
    setAlbum(r.album);
    if (r.fresh.length) tell(r.fresh.length === 1 ? "New in your collection" : `${r.fresh.length} new in your collection`, `${r.album.length} of ${ALBUM_SIZE} found`, r.fresh[0]);
    r.finished.forEach((s) => tell(`Set complete: ${s.name}`, s.perk, s.items[0]));
  }
  async function restoreItem(item: BenchItem, clean: number): Promise<{ grade: Grade; trueValue: number } | null> {
    try {
      const r = await post<{ grade: Grade; trueValue: number; itemToken: string }>("/api/customer", { mode: "restore", itemToken: item.token, clean, sessionId, player, day });
      setShelf((sh) => sh.map((s) => (s.token === item.token ? { ...s, token: r.itemToken, trueValue: r.trueValue, restored: true } : s)));
      track("restored"); if (r.grade === "mint") track("mint");
      return r;
    } catch { return null; }
  }
  // Each container you win: pay for it, cash in what the yard bought, and load the van items onto the shelf.
  function onLot(r: LotResult) {
    if (!r.won) return;
    goodDeal(r.profit > 0); // a profitable container counts towards your combo too
    setCash((c) => c - r.price + r.yardCash);
    const items: ShelfItem[] = r.kept.filter((i) => !i.junk && i.itemToken).map((i) => ({
      token: i.itemToken!, name: i.name, emoji: i.emoji, category: i.category, paid: i.paid, isFake: false, trueValue: i.trueValue,
    }));
    setShelf((sh) => [...sh, ...items]);
    setStats((st) => ({ ...st, deals: st.deals + 1, auctionsWon: st.auctionsWon + 1 }));
    track("lotWon");
    if (r.profit > 0) track("lotProfit");
    if (r.profit >= 400) track("lotBig");
    if (r.price < 1000) track("lotCheap");
    found(items.map((i) => i.emoji));
    if (r.yardCash > 0) flash(`🏷️ Yard paid ${fmt(r.yardCash)}`, "good");
  }
  function onAuctionDone() {
    window.scrollTo(0, 0);
    if (shelf.some((s) => !s.isFake && !s.restored)) setScreen("bench"); else openShop();
  }
  function openShop() {
    window.scrollTo(0, 0);
    setScreen("shop");
    nextCustomer(-1, shelf);
  }

  function flash(text: string, tone: "good" | "bad" | "info" = "info") {
    setToast({ text, tone });
    setTimeout(() => setToast(null), 2600);
  }
  function remember(rec: HaggleRecord) {
    historyRef.current = [...historyRef.current, rec].slice(-30);
    localStorage.setItem("hh_history", JSON.stringify(historyRef.current));
  }

  // ---------- Tutorial, daily crate and styles ----------
  function openTutorial(then: "play" | "home") { afterTutorial.current = then; setScreen("tutorial"); window.scrollTo(0, 0); }
  function tutorialDone() {
    localStorage.setItem("hh_tutorial", "1");
    if (afterTutorial.current === "play") startGame(); else setScreen("welcome");
  }
  function pressStart() {
    sfx.register();
    if (localStorage.getItem("hh_tutorial")) startGame(); else openTutorial("play"); // first time here: learn by doing
  }
  function openDaily() {
    sfx.gavel();
    window.scrollTo(0, 0);
    if (daily.last?.num === dailyNumber()) { setDailyXp(0); setScreen("dailyResult"); return; }
    setSessionId(crypto.randomUUID());
    setPowers(DAILY_POWERS); // the same tools for everyone
    setScreen("daily");
  }
  // Saved the moment the hammer falls, so a refresh can't buy a second try.
  function onDaily(o: DailyOutcome) {
    const first = loadDaily().last?.num !== o.num;
    setDaily(saveDaily(o));
    const earned = first ? DAILY_XP + (o.score > 0 ? Math.min(200, Math.round(o.score / 10)) : 0) : 0;
    setDailyXp(earned);
    if (earned) { setXp(xp + earned); localStorage.setItem("hh_xp", String(xp + earned)); }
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
    const perks = albumPerks(loadAlbum()); // finished sets help in every run
    const begin = START_CASH + levelFor(xp).startBonus + perks.reduce((t, p) => t + (p.cash ?? 0), 0);
    const kit = { ...START_POWERS };
    perks.forEach((p) => { if (p.power) kit[p.power] += 1; });
    missionsDone.current = 0;
    setStartCash(begin); setXpGain(null);
    setDay(1); setCash(begin); setStrikes(0); setBonus(0); setShelf([]);
    setPowers(kit); setStreak(0); setComboPop(null);
    setStats({ fakesBought: 0, fakesSpotted: 0, deals: 0, auctionsWon: 0 });
    await loadDay(1, s, sid, name, { cash: begin, profit: 0, strikes: 0, fakesBought: 0, fakesSpotted: 0, deals: 0 });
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
      setSpun(false);
      setMissions(missionsFor(s, d));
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
        flash(`${c.emoji} Nothing on your shelf to buy`, "info");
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
  const latest = useRef<{ nextCustomer: () => void; finishGame: (won: boolean, cash: number) => void }>({ nextCustomer: () => {}, finishGame: () => {} });
  const cashRefValue = useRef(cash);
  cashRefValue.current = cash;
  const cashRef = () => cashRefValue.current;

  // ---------- Player actions ----------
  // ---------- Power-ups, lucky wheel and streaks ----------
  function addPower(k: PowerKey, n = 1) { setPowers((p) => ({ ...p, [k]: p[k] + n })); }
  function spendPower(k: PowerKey): boolean {
    if (powers[k] <= 0) return false;
    setPowers((p) => ({ ...p, [k]: p[k] - 1 }));
    return true;
  }
  function onPrize(p: Prize, label: string) {
    setTimeout(() => setSpun(true), 2200); // let the player see where it landed
    if (p.kind === "power") addPower(p.power);
    else if (p.kind === "cash") setCash((c) => c + p.amount);
    else setBonus((b) => b + p.amount);
    flash(`🎡 You won ${label}!`, "good");
  }
  // A good deal (bought genuine, or sold at a profit) grows your streak; every 3 in a row pays out.
  function goodDeal(good: boolean) {
    if (!good) { if (streak >= 2) flash(`💔 Streak of ${streak} broken`, "bad"); setStreak(0); return; }
    const n = streak + 1;
    setStreak(n);
    const stars = Math.round(COMBO_STARS * comboMult(n));
    setBonus((b) => b + stars);
    setComboPop({ id: Date.now(), text: `+${stars} ⭐`, mult: comboMult(n) });
    if (n % 3 === 0) {
      const k = randomPower();
      addPower(k);
      const extra = 50 * n;
      setBonus((b) => b + extra);
      setStreakPop(`🔥 ${n} IN A ROW! +${extra} ⭐ and ${POWER_INFO[k].icon} ${POWER_INFO[k].name}`);
      sfx.win();
      setTimeout(() => setStreakPop(null), 2600);
    }
  }
  async function usePower(k: PowerKey) {
    if (!haggle || haggle.done || busy) return;
    if (k === "xray") {
      if (haggle.customer.role !== "seller" || haggle.xray !== undefined || !spendPower("xray")) return;
      setBusy(true);
      try {
        const r = await post<{ isFake: boolean }>("/api/customer", { mode: "xray", token: haggle.customer.token, sessionId, player, day });
        sfx.whoosh();
        setHaggle((h) => h && { ...h, xray: r.isFake, transcript: [...h.transcript, { who: "player", text: "🔬 *scans the item with X-Ray specs*" }] });
        flash(r.isFake ? "🔬 X-Ray: it's a FAKE!" : "🔬 X-Ray: it's GENUINE", r.isFake ? "bad" : "good");
      } catch (e) { addPower("xray"); flash(e instanceof Error ? e.message : "X-Ray failed", "bad"); }
      finally { setBusy(false); }
    }
    if (k === "charm") {
      if (haggle.charmed || !spendPower("charm")) return;
      setBusy(true);
      try {
        const r = await post<{ stateToken: string; reply: string }>("/api/customer", { mode: "charm", token: haggle.customer.token, itemToken: haggle.shelfItem?.token, stateToken: haggle.stateToken, sessionId, player, day });
        sfx.coin();
        setHaggle((h) => h && { ...h, charmed: true, stateToken: r.stateToken, transcript: [...h.transcript, { who: "player", text: "💬 *turns on the charm*" }, { who: "customer", text: r.reply }] });
        flash("💬 Charmed! They'll give you a better price", "good");
      } catch (e) { addPower("charm"); flash(e instanceof Error ? e.message : "Charm failed", "bad"); }
      finally { setBusy(false); }
    }
  }

  function inspect() {
    if (!haggle || haggle.inspected) return;
    sfx.pop();
    track("inspect");
    setHaggle({ ...haggle, inspected: true, transcript: [...haggle.transcript, { who: "player", text: "🔍 *inspects the item closely*" }] });
  }

  async function makeOffer() {
    if (!haggle || haggle.done || busy) return;
    const isSeller = haggle.customer.role === "seller";
    if (isSeller && cash < 10) { flash("No cash left. Pass, and sell something to the next buyer.", "bad"); return; }
    if (isSeller && offer > cash) { flash("You don't have that much cash.", "bad"); return; }
    if (offer < 10) return;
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
        sfx.rival();
        setHaggle({ ...haggle, transcript: t2, firstOffer, standing: res.price, stateToken: res.stateToken, round: res.round });
        return;
      }
      setHaggle({ ...haggle, transcript: t2, firstOffer, stateToken: res.stateToken, round: res.round, done: true, outcome: res.action === "walk" ? "walk" : "deal" });

      if (res.action === "walk") {
        record("walk");
        sfx.whoosh();
        flash(`🚪 ${haggle.customer.name} walked out`, "info");
        return;
      }
      // Deal! Let the DEAL! stamp land before the appraiser gives the verdict.
      sfx.stamp(); buzz("sold");
      await new Promise((ok) => setTimeout(ok, 1300));
      const quick = res.round <= 2 ? QUICK_DEAL_BONUS : 0;
      if (quick) { setBonus((b) => b + quick); track("quickDeal"); }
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
        setReveal({ emoji: haggle.item.emoji, name: haggle.item.name, fake: res.reveal.isFake, value: res.reveal.trueValue, kind: "bought" });
        goodDeal(!res.reveal.isFake);
        if (!res.reveal.isFake) { track("boughtReal"); found([haggle.item.emoji]); }
        if (res.reveal.isFake) {
          const ns = strikes + 1;
          setStrikes(ns);
          setStats((s) => ({ ...s, fakesBought: s.fakesBought + 1 }));
          setShake(true); setTimeout(() => setShake(false), 600);
          sfx.buzzer(); buzz("bad");
          flash(`💔 Strike ${ns}!`, "bad");
          if (ns >= MAX_STRIKES) setTimeout(() => latest.current.finishGame(false, newCash), 1200);
        } else {
          sfx.register();
          if (quick) flash(`⚡ +${quick} quick deal`, "good");
        }
      } else if (!isSeller && haggle.shelfItem) {
        setCash((c) => c + res.price);
        sfx.coin();
        const gain = res.price - haggle.shelfItem.paid;
        setShelf((sh) => sh.filter((s) => s.token !== haggle.shelfItem!.token));
        record("deal");
        goodDeal(gain > 0);
        if (gain > 0) track("goodSale");
        if (gain >= 300) track("bigSale");
        flash(`💰 Sold! ${gain >= 0 ? "+" : ""}${fmt(gain)} profit`, gain >= 0 ? "good" : "bad");
        if (gain >= BIG_SALE) setHaggle((h) => h && { ...h, brag: {
          kicker: "What a sale!", headline: `+${fmt(gain)}`, good: true, player, caption: `Bought for ${fmt(haggle.shelfItem!.paid)}, sold for ${fmt(res.price)}`,
          item: { emoji: haggle.item.emoji, name: haggle.item.name, value: haggle.shelfItem!.trueValue },
          text: `I sold ${/^[aeiou]/i.test(haggle.item.name) ? "an" : "a"} ${haggle.item.name} for ${fmt(res.price)} and made ${fmt(gain)} profit! 🤝\nPlay Haggle House: ${window.location.origin}`,
        } });
      }
    } catch (e) {
      setHaggle((h) => h && !h.done ? haggle : h); // the offer never arrived, so take the line back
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
        setReveal({ emoji: haggle.item.emoji, name: haggle.item.name, fake: res.reveal.isFake, value: res.reveal.trueValue, kind: "passed" });
        if (res.reveal.isFake) {
          setBonus((b) => b + FAKE_SPOTTED_BONUS);
          track("spotFake");
          setStats((s) => ({ ...s, fakesSpotted: s.fakesSpotted + 1 }));
          flash(`🕵️ +${FAKE_SPOTTED_BONUS} fake spotted`, "good");
          sfx.win();
        } else {

        }
      } catch (e) {
        flash(e instanceof Error ? e.message : "Something went wrong", "bad");
      } finally {
        setBusy(false);
      }
    }
    // Wait for the bonus above to be counted, or the last customer's would miss the final score.
    setTimeout(() => latest.current.nextCustomer(), 0);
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
      finishGame(finalCash > startCash, finalCash);
      return;
    }
    setScreen("dayEnd");
  }

  function finishGame(didWin: boolean, finalCash: number) {
    const s = finalCash - startCash + bonus;
    const parts = xpForGame({ profit: finalCash - startCash, deals: stats.deals, fakesSpotted: stats.fakesSpotted, auctionsWon: stats.auctionsWon, won: didWin });
    if (missionsDone.current) parts.push({ label: "Missions", icon: "🎯", xp: missionsDone.current * MISSION_XP });
    const gained = parts.reduce((t, p) => t + p.xp, 0);
    setXpGain({ before: xp, after: xp + gained, parts });
    setXp(xp + gained);
    localStorage.setItem("hh_xp", String(xp + gained));
    setWon(didWin);
    setFinalScore(s);
    setBoard(addRun({ name: player, score: s, won: didWin, day, at: Date.now() }));
    if (s > best) { localStorage.setItem("hh_best", String(s)); setBest(s); }
    setScreen("gameOver");
    (didWin ? sfx.win : sfx.lose)();
    post("/api/log", {
      kind: "session_end", player, sessionId,
      data: { won: didWin, dayReached: day, score: s, finalCash, strikes, ...stats },
    }).catch(() => {});
  }

  // Delayed calls go through here, so they always use the newest score and stats.
  useEffect(() => { latest.current = { nextCustomer, finishGame }; });

  // ---------- Rendering ----------
  // Day 1 is bright, day 2 is sunset, day 3 is night. Each day also gets later after the auction.
  const time = screen === "welcome" || screen === "loading" || screen === "tutorial" ? 0 : screen === "daily" || screen === "dailyResult" ? 1 : screen === "gameOver" ? 4 : Math.min(4, (day - 1) * 2 + (["bench", "shop", "dayEnd"].includes(screen) ? 1 : 0));
  const place: Place = screen === "shop" || screen === "bench" ? "shop" : screen === "dayEnd" || (screen === "gameOver" && !won) ? "night" : ["auction", "daily", "dailyResult", "tutorial"].includes(screen) ? "yard" : "front";
  return (
    <LookContext.Provider value={look}>
    <main className="relative min-h-dvh text-amber-50 flex justify-center overflow-x-clip">
      <div className="fixed inset-0 -z-0 pointer-events-none"><Backdrop place={place} time={time} sharp={["welcome", "loading", "dayEnd"].includes(screen)} awning={styleOf(look, "awning").value} /></div>
      <div className={`app-fit relative w-full max-w-md ${["auction", "shop", "daily", "tutorial", "dayIntro", "bench", "dayEnd", "gameOver"].includes(screen) ? "wide:max-w-4xl min-[1100px]:!max-w-[1240px]" : screen === "welcome" ? "wide:max-w-[1240px]" : ""} flex flex-col gap-3 wide:gap-2 ${shake ? "animate-shake" : ""}`}>
        {screen === "welcome" && <Welcome xp={xp} player={player} setPlayer={setPlayer} best={best} daily={daily} found={album.length} onStart={pressStart} onDaily={openDaily} onTutorial={() => { sfx.tap(); openTutorial("home"); }} onMenu={(m) => { sfx.tap(); setMenu(m); }} error={errorMsg} muted={muted} onMute={toggleMute} music={music} onMusic={toggleMusic} speed={speed} onSpeed={setSpeed} />}

        {screen === "tutorial" && <Tutorial onDone={tutorialDone} doneLabel="Got it!" />}

        {screen === "daily" && (
          <Auction
            day={2} seed="daily" sessionId={sessionId} player={player} history={[]} cash={DAILY_CASH} demo={false}
            renderThinking={() => null} onLot={() => {}} onDone={() => setScreen(loadDaily().last?.num === dailyNumber() ? "dailyResult" : "welcome")}
            powers={powers} spendPower={spendPower} speed={speed} onSpeed={setSpeed} onShare={setShare} daily onDaily={onDaily}
          />
        )}
        {screen === "dailyResult" && daily.last && <DailyResult save={daily} xp={dailyXp} onShare={() => { sfx.tap(); setShare(dailyShare(daily, player)); }} onHome={() => { sfx.tap(); setScreen("welcome"); }} />}

        {screen === "loading" && (
          <div className="flex-1 flex flex-col items-center justify-center gap-4 py-24">
            <ItemArt emoji="⏱️" className="w-32 h-32 animate-sway" />
            <p className="on-scene text-lg">Planning your day…</p>
          </div>
        )}

        {screen === "dayIntro" && plan && (
          <div className="two-page animate-pop">
            <div className="flex flex-col gap-4">
            <div className="text-center">
              <p className="on-scene text-lg">Day {plan.day} of 3</p>
              <h2 className="game-title text-5xl">{DAY_TITLE[plan.day]}</h2>
              <DayTrack current={plan.day} />
            </div>
            <div className="rounded-2xl bg-[#efe2c6] text-stone-900 p-4 shadow-[0_14px_30px_rgba(0,0,0,0.55)] rotate-[-1deg] !rounded-sm">
              <p className="font-serif text-center text-lg font-bold border-y-2 border-double border-stone-900/60 py-0.5 mb-2">The Daily Haggle</p>
              <p className="text-lg font-bold leading-snug font-serif">{plan.news}</p>
            </div>
            <div className="panel bg-gradient-to-b from-amber-800 to-amber-900 p-3">
              <p className="font-display text-lg text-white mb-1 text-center">Today&apos;s customers</p>
              <div className="flex justify-center gap-1.5">
                {customers.map((c) => (
                  <div key={c.id} className="flex-1 min-w-0 max-w-12 flex flex-col items-center">
                    <div className="w-full aspect-square [&>span]:shrink-0 rounded-full bg-sky-300 border border-stone-950/80 flex items-end justify-center overflow-hidden"><Face k={c.key} mood="neutral" size={44} /></div>
                    <span className="text-sm mt-0.5">{c.role === "seller" ? "📦" : "💰"}</span>
                  </div>
                ))}
              </div>
              <p className="text-sm font-bold text-white/90 text-center mt-1">📦 brings an item · 💰 wants to buy</p>
            </div>
            </div>
            <div className="flex flex-col gap-4">
            <Missions missions={missions} />
            {!spun && <LuckyWheel onPrize={onPrize} />}
            <ThinkingPanel title="Market Master set today's difficulty" info={{ reasoning: plan.reasoning, trace: plan.trace, source: plan.source, error: plan.error }} open={showThinking} setOpen={setShowThinking} />
            <button className={`${spun ? "stick" : ""} btn-primary`} onClick={() => { sfx.gavel(); setScreen("auction"); }}>Go to the morning auction</button>
            </div>
          </div>
        )}

        {screen === "auction" && (
          <>
            <Hud day={day} cash={cash} profit={profit} score={score} strikes={strikes} muted={muted} onMute={toggleMute} level={shopLevel} />
            <Auction
              key={`${seed}-${day}`} day={day} seed={seed} sessionId={sessionId} player={player} history={historyRef.current} cash={cash} demo={isDemo()}
              renderThinking={(title, info) => <ThinkingPanel title={title} info={info} open={showThinking} setOpen={setShowThinking} />}
              onLot={onLot} onDone={onAuctionDone}
              powers={powers} spendPower={spendPower}
              speed={speed} onSpeed={setSpeed} onShare={setShare}
            />
          </>
        )}

        {screen === "bench" && <Workbench items={shelf.filter((s) => !s.isFake && !s.restored)} onRestore={restoreItem} onDone={openShop} />}

        {screen === "shop" && (
          <>
            <Hud day={day} cash={cash} profit={profit} score={score} strikes={strikes} muted={muted} onMute={toggleMute} level={shopLevel} />
            <div className="flex items-center justify-center gap-2 -my-1">
              <CustomerQueue customers={customers} idx={idx} />
              <ComboBadge streak={streak} pop={comboPop} />
            </div>
            {streakPop && (
              <div className="fixed inset-x-0 top-1/3 z-50 flex justify-center pointer-events-none">
                <div className="mx-4 rounded-3xl border border-stone-950/80 bg-gradient-to-b from-yellow-300 to-orange-500 px-5 py-4 text-center font-display text-xl text-stone-900 animate-pop shadow-[0_4px_12px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.18)]">{streakPop}</div>
              </div>
            )}

            {haggle ? (
              <>
                <HaggleView level={shopLevel} time={time} haggle={haggle} offer={offer} setOffer={setOffer} cash={cash} busy={busy} onInspect={inspect} onOffer={makeOffer} onPass={passCustomer} onShare={setShare} />
                {!haggle.done && (
                  <PowerBar powers={powers} where="shop" onUse={usePower} disabled={busy}
                    used={{ xray: haggle.customer.role !== "seller" || haggle.xray !== undefined, charm: !!haggle.charmed }} />
                )}
              </>
            ) : (
              <div className="py-20 text-center"><div className="text-6xl animate-bounce">🚶</div><p className="on-scene text-base mt-2">{busy ? "Someone's walking in…" : ""}</p></div>
            )}

            {ai && <ThinkingPanel title={`${haggle?.customer.name ?? "Customer"}'s AI brain`} info={ai} open={showThinking} setOpen={setShowThinking} />}
            <Shelf shelf={shelf} />
            <Missions missions={missions} />
          </>
        )}

        {screen === "dayEnd" && (
          <div className="my-auto wide:w-full wide:max-w-lg wide:mx-auto flex flex-col gap-4 py-6 animate-pop text-center">
            <h2 className="game-title text-5xl">Day {day} done!</h2>
            <DayTrack current={day + 1} />
            <div className="grid grid-cols-2 gap-2 text-left">
              <Tile icon="💰" label="Cash" value={fmt(cash)} />
              <Tile icon={profit >= 0 ? "📈" : "📉"} label="Profit" value={`${profit >= 0 ? "+" : ""}${fmt(profit)}`} tone={profit >= 0 ? "good" : "bad"} />
              <Tile icon="❤️" label="Lives" value={`${MAX_STRIKES - strikes} / ${MAX_STRIKES}`} tone={strikes ? "bad" : "good"} />
              <Tile icon="🗄️" label="On shelf" value={String(shelf.length)} />
            </div>
            <Missions missions={missions} title={`Missions done: ${missions.filter(isDone).length} of 3`} />
            <p className="on-scene text-base">Tomorrow gets harder</p>
            <button className="stick btn-primary" onClick={() => loadDay(day + 1)}>Start Day {day + 1}</button>
          </div>
        )}

        {screen === "gameOver" && (
          <GameOver won={won} score={finalScore} best={best} stats={stats} strikes={strikes} xpGain={xpGain} player={player} sessionId={sessionId} day={day} board={board} onShare={setShare} onReplay={startGame} onHome={() => setScreen("welcome")} />
        )}

        {reveal && <RevealStamp reveal={reveal} onClose={() => setReveal(null)} />}

        {menu === "styles" && <Overlay><Panel title="My style"><StylePicker xp={xp} look={look} onPick={(slot, id) => setLook((old) => { const l = { ...old, [slot]: id }; saveLook(l); return l; })} /></Panel><button className="btn-go mt-3" onClick={() => { sfx.tap(); setMenu(null); }}>Done</button></Overlay>}
        {menu === "board" && <Overlay><Panel title="Top runs"><Board board={board} /></Panel><button className="btn-go mt-3" onClick={() => { sfx.tap(); setMenu(null); }}>Close</button></Overlay>}
        {menu === "album" && <Overlay><Panel title="My collection"><Album album={album} /></Panel><button className="btn-go mt-3" onClick={() => { sfx.tap(); setMenu(null); }}>Done</button></Overlay>}
        {notice && (
          <div key={notice.id} role="status" className="fixed inset-x-0 top-3 z-[75] flex justify-center pointer-events-none px-3">
            <div className="ticket rounded-xl flex items-center gap-3 px-4 py-2 animate-notice">
              {notice.art ? <ItemArt emoji={notice.art} className="w-12 h-12" /> : <span className="text-3xl">🎯</span>}
              <span><span className="block font-display text-lg leading-tight">{notice.title}</span><span className="block text-[15px] font-semibold leading-snug">{notice.text}</span></span>
            </div>
          </div>
        )}
        {share && <ShareCard data={share} onClose={() => setShare(null)} />}

        {toast && !reveal && (
          <div className={`fixed left-1/2 -translate-x-1/2 top-20 w-max max-w-[92vw] text-center z-[70] rounded-full px-5 py-3 text-base font-black shadow-xl animate-pop ${toast.tone === "good" ? "bg-emerald-400 text-emerald-950" : toast.tone === "bad" ? "bg-rose-500 text-white" : "bg-amber-200 text-stone-900"}`}>
            {toast.text}
          </div>
        )}
      </div>
    </main>
    </LookContext.Provider>
  );
}

// ---------- Visual constants ----------
const DAY_ICON = ["", "🌤️", "⛅", "⛈️"];
const DAY_TITLE = ["", "Opening day", "Getting busy", "Forgery season"];
const TOOL_ICON: Record<string, { icon: string; label: string }> = {
  get_item_truth: { icon: "📦", label: "Item" },
  get_customer_profile: { icon: "👤", label: "Profile" },
  evaluate_offer: { icon: "⚖️", label: "Offer" },
  search_knowledge: { icon: "📚", label: "Guide (RAG)" },
  recall_player_history: { icon: "🧠", label: "Your habits" },
  get_player_performance: { icon: "📊", label: "Your results" },
  get_base_difficulty: { icon: "🎚️", label: "Base level" },
};
const moodFace = (left: number, total: number) => {
  const r = total ? left / total : 0;
  return r > 0.75 ? "😄" : r > 0.5 ? "🙂" : r > 0.25 ? "😐" : r > 0 ? "😠" : "😤";
};

// ---------- Small components ----------
function DayTrack({ current }: { current: number }) {
  return (
    <div className="flex items-center justify-center gap-1 mt-3">
      {[1, 2, 3].map((d) => (
        <div key={d} className="flex items-center gap-1">
          <div className={`flex flex-col items-center rounded-xl px-3 py-1.5 border-2 ${d === current ? "bg-amber-400 text-stone-900 !border-stone-900 scale-110" : d < current ? "bg-emerald-500 !border-stone-900" : "bg-amber-900 !border-stone-900"}`}>
            <span className="text-lg leading-none">{d < current ? "✅" : DAY_ICON[d]}</span>
            <span className="text-[12px] font-bold mt-0.5">{"🔥".repeat(d)}</span>
          </div>
          {d < 3 && <span className="on-scene">›</span>}
        </div>
      ))}
    </div>
  );
}

function Tile({ icon, label, value, tone }: { icon: string; label: string; value: string; tone?: "good" | "bad" }) {
  return (
    <div className="panel bg-gradient-to-b from-amber-900 to-amber-950 px-2 py-2 flex items-center gap-1.5">
      <span className="text-2xl">{icon}</span>
      <div>
        <div className="text-[13px] font-semibold text-stone-300">{label}</div>
        <div className={`text-xl game-num leading-tight ${tone === "good" ? "text-emerald-300" : tone === "bad" ? "text-rose-300" : ""}`}>{value}</div>
      </div>
    </div>
  );
}

// Counts smoothly from the old number to the new one (money "rolling" effect).
function AnimatedNumber({ value }: { value: number }) {
  const [shown, setShown] = useState(value);
  const from = useRef(value);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    let raf = 0;
    const step = (t: number) => {
      const p = Math.min(1, (t - start) / 700);
      const eased = 1 - Math.pow(1 - p, 3);
      setShown(Math.round(a + (value - a) * eased));
      if (p < 1) raf = requestAnimationFrame(step); else from.current = value;
    };
    raf = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(raf); from.current = value; };
  }, [value]);
  return <>{fmt(shown)}</>;
}

function Hud({ day, cash, profit, score, strikes, muted, onMute, level }: { day: number; cash: number; profit: number; score: number; strikes: number; muted: boolean; onMute: () => void; level: ShopLevel }) {
  const prev = useRef(cash);
  const [delta, setDelta] = useState<{ n: number; id: number } | null>(null);
  useEffect(() => {
    if (cash !== prev.current) {
      setDelta({ n: cash - prev.current, id: Date.now() });
      prev.current = cash;
      const t = setTimeout(() => setDelta(null), 1600);
      return () => clearTimeout(t);
    }
  }, [cash]);
  return (
    <header className="hud relative z-20 panel bg-gradient-to-b from-amber-800 to-amber-900 px-2 py-1.5 wide:py-1 w-full wide:max-w-2xl wide:mx-auto flex items-center justify-between gap-1 whitespace-nowrap">
      <span className="flex items-center gap-0.5">
        <span className="rounded-lg bg-amber-400 text-stone-900 text-[12px] font-black px-1.5 py-0.5" title={level.title}>{level.emoji}{level.level}</span>
        <span className="text-lg whitespace-nowrap" title={`Day ${day}`}>{DAY_ICON[day]}<span className="text-[13px] font-black align-middle" aria-label={`Day ${day} of 3`}>{day}</span></span>
      </span>
      <span className="relative flex items-center gap-0.5 game-num text-[17px]">
        <span className={`text-lg ${delta && delta.n > 0 ? "animate-coin-spin" : ""}`}>💰</span><AnimatedNumber value={cash} />
        {delta && (
          <span key={delta.id} className={`absolute left-6 -bottom-6 text-sm font-black animate-float-up ${delta.n > 0 ? "text-emerald-300" : "text-rose-300"}`}>
            {delta.n > 0 ? "+" : "−"}{fmt(Math.abs(delta.n))}
          </span>
        )}
        {delta && delta.n > 0 && Array.from({ length: 6 }, (_, i) => (
          <span key={`${delta.id}-${i}`} className="absolute text-base animate-coin-burst pointer-events-none" style={{ left: 8, top: 0, ["--dx" as string]: `${(i - 2.5) * 14}px`, animationDelay: `${i * 40}ms` }}>🪙</span>
        ))}
      </span>
      <span className={`text-[13px] font-black ${profit >= 0 ? "text-emerald-300" : "text-rose-300"}`}>{profit >= 0 ? "▲" : "▼"}{fmt(Math.abs(profit))}</span>
      <span className="flex items-center text-[13px] font-black"><span>⭐</span><AnimatedNumber value={score} /></span>
      <span className="text-[13px] tracking-[-0.2em] pr-1" aria-label={`${MAX_STRIKES - strikes} lives left`}>
        {Array.from({ length: MAX_STRIKES }, (_, i) => (i < MAX_STRIKES - strikes ? "❤️" : "🖤")).join("")}
      </span>
      <button className="text-base" onClick={onMute} aria-label={muted ? "Sound on" : "Mute"}>{muted ? "🔇" : "🔊"}</button>
    </header>
  );
}

function CustomerQueue({ customers, idx }: { customers: PublicCustomer[]; idx: number }) {
  return (
    <div className="queue flex items-center justify-center gap-1.5">
      {customers.map((c, i) => (
        <div key={c.id} className={`rounded-full flex items-end justify-center overflow-hidden transition-all ${i === idx ? "w-11 h-11 bg-amber-400 border border-stone-950/80" : i < idx ? "w-8 h-8 bg-emerald-400 border border-stone-950/80 text-stone-900" : "w-8 h-8 bg-sky-300 border border-stone-950/80"}`}>
          {i < idx ? <span className="self-center text-sm">✓</span> : <Face k={c.key} mood="neutral" size={i === idx ? 40 : 30} />}
        </div>
      ))}
    </div>
  );
}

function Welcome({ xp, player, setPlayer, best, daily, found, onStart, onDaily, onTutorial, onMenu, error, muted, onMute, music, onMusic, speed, onSpeed }: { xp: number; player: string; setPlayer: (s: string) => void; best: number; daily: DailySave; found: number; onStart: () => void; onDaily: () => void; onTutorial: () => void; onMenu: (m: "board" | "styles" | "album") => void; error: string; muted: boolean; onMute: () => void; music: boolean; onMusic: () => void; speed: Speed; onSpeed: (s: Speed) => void }) {
  return (
    <div className="home">
      <div className="absolute top-4 right-3 z-10 flex gap-1.5">
        <button className="btn-round !text-lg" onClick={onMute} aria-label={muted ? "Sound on" : "Mute"}>{muted ? "🔇" : "🔊"}</button>
        <button className={`btn-round !text-lg ${music && !muted ? "" : "grayscale brightness-75"}`} onClick={onMusic} aria-label={music ? "Music off" : "Music on"} aria-pressed={music}>🎵</button>
      </div>
      <div className="home-title">
        <h1 className="logo">Haggle<br />House</h1>
        <p className="on-scene text-[17px] mt-2">Save your uncle&apos;s pawn shop in three days.<br className="hidden wide:inline" /> Watch out for fakes.</p>
      </div>
      <div className="home-cast" aria-hidden>
        {["rose", "hank", "vinnie"].map((k) => <Face key={k} k={k} mood="neutral" size={150} />)}
      </div>
      <div className="home-menu">
      <input className="rounded-xl border border-amber-300/40 bg-stone-950/75 px-4 py-2.5 text-amber-50 text-lg text-center font-display placeholder:text-stone-300" placeholder="Your name" value={player === "Shop owner" ? "" : player} maxLength={24} onChange={(e) => setPlayer(e.target.value)} aria-label="Your name" />
      {error && <p className="text-rose-300 text-sm text-center">{error}</p>}
      <button className="btn-primary" onClick={onStart}>Open the shop</button>
      <DailyCard daily={daily} onOpen={onDaily} />
      <div className="grid grid-cols-4 gap-2">
        {([["🖼️", `Found ${found}/${ALBUM_SIZE}`, () => onMenu("album")], ["🎓", "How to play", onTutorial], ["🏆", best > 0 ? `Best ${fmt(best)}` : "Top runs", () => onMenu("board")], ["🎨", "My style", () => onMenu("styles")]] as const).map(([icon, label, go]) => (
          <button key={label} onClick={go} className="ticket py-1.5 text-center transition active:translate-y-0.5">
            <span className="block text-2xl leading-tight">{icon}</span>
            <span className="block font-display text-[13px] whitespace-nowrap">{label}</span>
          </button>
        ))}
      </div>

      <ShopLevelCard xp={xp} />
      <div className="panel bg-gradient-to-b from-amber-800 to-amber-900 p-2">
        <p className="text-center text-sm font-bold text-amber-100 mb-1.5">Game speed</p>
        <div className="grid grid-cols-3 gap-1.5" role="radiogroup" aria-label="Game speed">
          {SPEED_ORDER.map((s) => (
            <button key={s} role="radio" aria-checked={speed === s} onClick={() => { sfx.tap(); onSpeed(s); }}
              className={`rounded-xl border border-stone-950/80 py-1.5 font-display text-sm transition ${speed === s ? "bg-amber-300 text-stone-900 scale-105 shadow-[0_4px_12px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.18)]" : "bg-stone-800 text-amber-100"}`}>
              {SPEEDS[s].icon} {SPEEDS[s].label}
            </button>
          ))}
        </div>
        <p className="text-center text-[12px] text-amber-100/80 mt-1">{speed === "chill" ? "Relaxed: more time to read and decide." : speed === "fast" ? "Quick auctions for pros." : "The standard pace."}</p>
      </div>
      <details className="panel bg-amber-900 px-3 py-2 text-sm text-amber-100">
        <summary className="font-semibold cursor-pointer">📜 Story and full rules</summary>
        <div className="mt-2 space-y-1.5 text-amber-100/90 text-[13px] leading-snug">
          <p>🔨 <b>Each morning:</b> 3 containers go up for auction, one after another. You get 5 seconds to inspect what&apos;s in the open (sealed boxes stay a mystery), then <b>Bid</b> or <b>Leave</b> against 3 AI rivals before &ldquo;Going once… going twice… SOLD!&rdquo;</p>
          <p>💪 <b>Big bids:</b> hold BID to charge it up. A big jump can scare Hank and Vinnie into quitting sooner.</p>
          <p>🎭 <b>Know your rivals:</b> Vinnie bluffs, and Tiffany strikes as the hammer falls. Use 👀 Read room to see who&apos;s nearly out of money.</p>
          <p>🚐 <b>Your van:</b> take up to 3 items a day to your shop. The yard buys everything else on the spot for 70% of its value.</p>
          <p>Your uncle left you his pawn shop and 5,000 coins. Every customer is an AI with their own personality, and some are con artists selling fakes.</p>
          <p>📦 <b>Sellers:</b> tap 🔍 for a clue, slide your price, tap 🤝 Offer, or 🚪 Pass.</p>
          <p>💰 <b>Buyers:</b> want items from your shelf. Slide your asking price and tap 🤝 Ask.</p>
          <p>😄→😤 Customers lose patience with every offer and may walk out.</p>
          <p>❤️ Buying a fake costs a life. Lose all 3 and the shop closes. Each day is harder.</p>
          <p>⭐ Score = profit + {FAKE_SPOTTED_BONUS} per fake you pass on + {QUICK_DEAL_BONUS} per deal closed in 2 offers + {COMBO_STARS} per good deal, multiplied up to x3 for good deals in a row.</p>
          <p>👑 Every game earns XP that levels up your shop and gives you more starting cash.</p>
        </div>
      </details>
      <p className="text-center text-[13px] text-stone-300">Pretend coins only. No real money.</p>
      </div>
    </div>
  );
}

// COMBO: every good deal in a row is worth more bonus points. One bad deal resets it.
const COMBO_STARS = 20;
const comboMult = (n: number) => (n >= 5 ? 3 : n >= 3 ? 2 : n === 2 ? 1.5 : 1);
function ComboBadge({ streak, pop }: { streak: number; pop: { id: number; text: string; mult: number } | null }) {
  if (streak < 1) return null;
  return (
    <div key={streak} className="shrink-0 relative flex items-center gap-1.5 rounded-full bg-gradient-to-r from-orange-500 to-rose-600 border border-stone-950/80 px-2 py-0.5 text-white animate-pop shadow-[0_4px_12px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.18)]">
      <span className="font-display text-xl drop-shadow-[0_2px_3px_rgba(0,0,0,0.65)]">x{comboMult(streak)}</span>
      <span className="text-[13px] font-black" aria-label={`${streak} good deals in a row`}>🔥{streak}</span>
      {streak % 3 === 2 && <span className="text-base animate-bob" title="1 more good deal for a reward">🎁</span>}
      {pop && <span key={pop.id} aria-hidden className="absolute right-2 -top-2 font-display text-2xl text-yellow-300 drop-shadow-[0_2px_3px_rgba(0,0,0,0.65)] animate-float-up pointer-events-none">{pop.text}</span>}
    </div>
  );
}

function HaggleView({ level, time, haggle, offer, setOffer, cash, busy, onInspect, onOffer, onPass, onShare }: {
  level: ShopLevel; time: number; haggle: Haggle; offer: number; setOffer: (n: number) => void; cash: number; busy: boolean;
  onInspect: () => void; onOffer: () => void; onPass: () => void; onShare: (d: ShareData) => void;
}) {
  const isSeller = haggle.customer.role === "seller";
  const patienceLeft = Math.max(0, haggle.customer.patience - haggle.round);
  const [showChat, setShowChat] = useState(false);

  const [min, max] = useMemo(() => {
    if (isSeller) {
      // Never start the slider above what's in the till, or a nearly broke player gets an Offer button that can't work.
      const till = Math.max(10, Math.floor(cash / 10) * 10);
      const low = Math.min(round10(haggle.firstStanding * 0.1), till);
      return [low, Math.max(low, Math.min(till, haggle.standing))];
    }
    const base = Math.max(haggle.standing, haggle.shelfItem?.paid ?? haggle.standing);
    return [haggle.standing, round10(base * 3)];
  }, [isSeller, haggle.firstStanding, haggle.standing, haggle.shelfItem?.paid, cash]);
  const shown = Math.min(max, Math.max(min, offer));
  const nudge = (d: number) => setOffer(Math.min(max, Math.max(min, shown + d)));

  const rarity = rarityFor(isSeller ? haggle.firstStanding / 1.4 : haggle.shelfItem?.trueValue ?? haggle.standing);
  const ratio = haggle.customer.patience ? patienceLeft / haggle.customer.patience : 0;
  const haggleMood: Mood = haggle.done
    ? (haggle.outcome === "walk" ? "angry" : haggle.customer.key === "vinnie" || haggle.customer.key === "cordelia" || haggle.customer.key === "jack" ? "smug" : "happy")
    : busy ? "thinking" : ratio > 0.6 ? "happy" : ratio > 0.3 ? "neutral" : ratio > 0 ? "annoyed" : "angry";

  return (
    <section className="haggle-fit side-fit rounded-3xl overflow-clip shadow-[0_4px_12px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.18)] animate-pop border border-stone-950/80 wide:grid wide:grid-cols-2">
      {/* The scene: shop wall with the customer */}
      <div className="shop-scene px-3 pt-3 relative overflow-hidden flex flex-col min-h-[378px] wide:min-h-[340px] min-[1100px]:!min-h-[484px] [container-type:inline-size]">
        <ShopInterior wall={level.wall} time={time}>
          <div className="absolute left-[56%] flex items-end" style={{ bottom: "calc(51.5cqw - var(--drop, 0px))" }}>
            {level.decor.filter(itemFile).map((d, i) => <ItemArt key={i} emoji={d} className="w-8 h-8" />)}
          </div>
        </ShopInterior>
        <div className="relative flex items-center gap-2">
          <span className={`shrink-0 text-[12px] font-black rounded-full px-2 py-1 ${isSeller ? "bg-amber-300 text-stone-900" : "bg-emerald-300 text-stone-900"}`}>{isSeller ? "Selling" : "Buying"}</span>
          <PatienceBar left={patienceLeft} total={haggle.customer.patience} />
        </div>

        {/* The duel: the last few lines slide in, theirs from the left, yours from the right */}
        <div className="shop-lines relative z-20 mt-2 flex flex-col gap-1.5 min-h-[84px]" aria-live="polite">
          {haggle.transcript.map((l, i) => ({ l, i })).slice(busy && !haggle.done ? -1 : -2).map(({ l, i }) => (
            <div key={i} className={`rounded-2xl border border-stone-950/80 px-3 py-1.5 text-[15px] font-bold leading-snug text-stone-900 max-w-[86%] ${l.who === "customer" ? "self-start bg-[#fbf3e2] rounded-bl-sm animate-slide-l" : "self-end bg-lime-200 rounded-br-sm animate-slide-r"}`}>{l.text}</div>
          ))}
          {busy && !haggle.done && (
            <div className="self-start flex items-center gap-1.5 rounded-2xl rounded-bl-sm border border-stone-950/80 bg-[#fbf3e2] px-3 py-2 text-[14px] font-black text-stone-900 animate-slide-l">
              {haggle.customer.name} is thinking
              <span className="flex gap-0.5" aria-hidden>{[0, 1, 2].map((d) => <span key={d} className="w-1.5 h-1.5 rounded-full bg-stone-900 animate-dot" style={{ animationDelay: `${d * 0.18}s` }} />)}</span>
            </div>
          )}
        </div>
        {haggle.done && (
          <div className="absolute inset-x-0 top-[34%] z-20 flex justify-center pointer-events-none">
            <span className={`animate-deal rounded-lg border-[5px] bg-[#f6ecd9] px-6 py-1 font-display text-5xl shadow-[0_4px_12px_rgba(0,0,0,0.45),inset_0_1px_0_rgba(255,255,255,0.18)] ${haggle.outcome === "walk" ? "border-rose-600 text-rose-600" : "border-emerald-600 text-emerald-600"}`}>{haggle.outcome === "walk" ? "NO DEAL" : "DEAL!"}</span>
          </div>
        )}

        {/* The customer stands behind the counter, the item lies on it */}
        <div className={`shop-customer absolute z-10 left-[4%] w-[49cqw] wide:w-[35cqw] min-[1100px]:!w-[51cqw] aspect-square [&>span]:!w-full [&>span]:!h-full ${busy ? "animate-bob" : ""}`} style={{ bottom: "calc(21.6cqw - var(--drop, 0px))" }}><Face k={haggle.customer.key} mood={haggleMood} size={178} badged={false} /></div>
        <p className="absolute z-10 left-[9%] font-display text-lg text-stone-900 bg-gradient-to-b from-amber-200 to-amber-400 rounded-md px-3 leading-snug shadow-[0_3px_8px_rgba(0,0,0,0.6)]" style={{ bottom: "calc(15.5cqw - var(--drop, 0px))" }}>{haggle.customer.name}</p>
        <div className="absolute z-10 right-[5%] flex flex-col items-center" style={{ bottom: "calc(6cqw - var(--drop, 0px))" }}>
          <div className="relative isolate">
            <RarityGlow rarity={rarity} />
            <ItemArt emoji={haggle.item.emoji} className="w-[33cqw] h-[33cqw]" />
            {haggle.xray !== undefined && (
              <span className={`absolute top-1/2 left-1/2 -translate-x-1/2 stamp !text-2xl !px-2 !py-0 bg-stone-950/70 ${haggle.xray ? "text-rose-300 border-rose-300" : "text-emerald-300 border-emerald-300"}`}>{haggle.xray ? "FAKE" : "REAL"}</span>
            )}
          </div>
          <span className={`-mt-2 font-display text-[13px] px-2 rounded whitespace-nowrap shadow-[0_2px_6px_rgba(0,0,0,0.6)] ${RARITY_LABEL[rarity].color}`}>{RARITY_LABEL[rarity].text}</span>
        </div>
      </div>

      {/* The counter with the item and price tags */}
      <div className="bg-counter px-3 pt-3 pb-2 flex flex-col gap-2" style={{ borderTopColor: level.counter }}>
        <div>
          <p className="font-display text-2xl text-amber-100 leading-tight">{haggle.item.name}</p>
          <p className="text-[15px] font-semibold text-stone-200 leading-snug mt-0.5">{haggle.item.visibleClue}</p>
          {isSeller && (haggle.inspected
            ? <p className="text-[15px] font-bold rounded-lg bg-amber-200 text-stone-900 px-2.5 py-1.5 mt-1.5 leading-snug animate-pop">🔍 {haggle.item.hiddenClue}</p>
            : <p className="text-[14px] font-semibold rounded-lg border border-dashed border-amber-300/50 text-amber-200 px-2.5 py-1 mt-1.5">There&apos;s a hidden clue. Tap Inspect.</p>)}
        </div>

        <div className="deal-bar flex flex-col gap-2">
        {/* Price tags: theirs vs yours */}
        <div className="grid grid-cols-2 gap-2">
          <div className="price-tag bg-gradient-to-b from-[#f8eed9] to-[#e2cfab] text-rose-600">
            <span className="text-sm font-bold text-stone-700">{isSeller ? "They ask" : "They offer"}</span>
            <span className="text-[32px] leading-none game-num">{fmt(haggle.standing)}</span>
          </div>
          <div className="price-tag bg-gradient-to-b from-[#f8eed9] to-[#e2cfab] text-emerald-700">
            <span className="text-sm font-bold text-stone-700">{isSeller ? "You offer" : "You ask"}</span>
            <span className="text-[32px] leading-none game-num">{fmt(shown)}</span>
          </div>
        </div>

        {!haggle.done ? (
          <>
            <div className="flex items-center gap-2">
              <button className="btn-round" disabled={busy} onClick={() => nudge(-50)} aria-label="Lower by 50">−</button>
              <input type="range" className="flex-1 accent-amber-400 h-8" min={min} max={max} step={10} value={shown} onChange={(e) => setOffer(Number(e.target.value))} aria-label="Your price" />
              <button className="btn-round" disabled={busy} onClick={() => nudge(50)} aria-label="Raise by 50">+</button>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {isSeller
                ? <button className="btn-icon ticket" disabled={haggle.inspected || busy} onClick={onInspect}><span className="text-2xl">🔍</span>Inspect</button>
                : <button className="btn-icon ticket" disabled={busy} onClick={() => setOffer(haggle.standing)}><span className="text-2xl">🎯</span>Match</button>}
              <button className="btn-icon !bg-gradient-to-b from-[#5fa862] to-[#28643a] text-white" disabled={busy} onClick={() => { setOffer(shown); onOffer(); }}><span className="text-2xl">🤝</span>{isSeller ? "Offer" : "Ask"}</button>
              <button className="btn-icon ticket" disabled={busy} onClick={onPass}><span className="text-2xl">🚪</span>{isSeller ? "Pass" : "Refuse"}</button>
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-2">
            {haggle.brag && <button className="btn-go" onClick={() => { sfx.tap(); onShare(haggle.brag!); }}>Share this sale</button>}
            <button className="btn-primary" onClick={onPass}>Next customer</button>
          </div>
        )}
        </div>

        <button className="text-[13px] text-stone-300 underline mx-auto" onClick={() => setShowChat(!showChat)}>{showChat ? "Hide" : "Show"} full chat ({haggle.transcript.length})</button>
        {showChat && (
          <div className="max-h-40 overflow-y-auto flex flex-col gap-1.5">
            {haggle.transcript.map((l, i) => (
              <div key={i} className={`rounded-xl px-3 py-1.5 text-xs max-w-[85%] ${l.who === "customer" ? "bg-[#fbf3e2] text-stone-900 self-start" : "bg-amber-400 text-stone-900 self-end"}`}>{l.text}</div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

// Their patience drains with every offer you make (never while you're reading).
function PatienceBar({ left, total }: { left: number; total: number }) {
  const f = total ? left / total : 0;
  return (
    <div className="relative flex-1 flex items-center gap-2" role="meter" aria-label="Customer patience" aria-valuenow={left} aria-valuemin={0} aria-valuemax={total}>
      <div className="relative flex-1 h-5 rounded-full border border-stone-950/80 bg-stone-800 overflow-hidden">
        <div className="absolute inset-0 origin-left transition-transform duration-700" style={{ transform: `scaleX(${f})`, background: f > 0.6 ? "#4f9455" : f > 0.3 ? "#c98a2c" : "#b23a2e" }} />
        {Array.from({ length: Math.max(0, total - 1) }, (_, i) => <span key={i} className="absolute inset-y-0 w-[3px] bg-stone-900/60" style={{ left: `${((i + 1) / total) * 100}%` }} />)}
        <span className="absolute inset-0 flex items-center justify-center text-[12px] font-black text-white drop-shadow-[0_1px_0_#000]">{left > 1 ? `${left} offers left` : left === 1 ? "Last offer!" : "Out of patience"}</span>
      </div>
      <span key={left} className={`text-3xl leading-none animate-pop ${left <= 1 ? "animate-shake" : ""}`}>{moodFace(left, total)}</span>
    </div>
  );
}

function RevealStamp({ reveal, onClose }: { reveal: Reveal; onClose: () => void }) {
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });
  useEffect(() => { const t = setTimeout(() => closeRef.current(), 2800); return () => clearTimeout(t); }, []);
  const good = reveal.kind === "bought" ? !reveal.fake : reveal.fake; // passing a fake is a good call
  const headline = reveal.kind === "bought" ? (reveal.fake ? "You got conned!" : "Nice buy!") : (reveal.fake ? "Good call!" : "It was real…");
  return (
    <button className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-6 animate-pop" onClick={onClose} aria-label="Close">
      <div className={`relative w-full max-w-xs rounded-3xl p-6 text-center shadow-2xl bg-gradient-to-b from-[#f8eed9] to-[#e2cfab] ${good ? "ring-2 ring-emerald-500" : "ring-2 ring-rose-500"}`}>
        <p className="text-base font-semibold text-stone-700">The appraiser says</p>
        <div className={`mx-auto my-3 w-32 h-32 rounded-3xl flex items-center justify-center text-[80px] ${reveal.fake ? "bg-rose-100 ring-4 ring-rose-500" : `rarity-${rarityFor(reveal.value)}`}`}><ItemArt emoji={reveal.emoji} className="w-28 h-28" /></div>
        <div className={`stamp ${reveal.fake ? "text-rose-600 border-rose-600" : "text-emerald-600 border-emerald-600"}`}>{reveal.fake ? "FAKE" : "GENUINE"}</div>
        <p className="font-display text-3xl text-stone-900 mt-3">{headline}</p>
        <p className="text-stone-600 text-sm mt-1">Real value 💰 {fmt(reveal.value)}</p>
        {reveal.kind === "bought" && reveal.fake && <p className="text-3xl mt-2">💔</p>}
        {reveal.kind === "passed" && reveal.fake && <p className="text-sm font-black text-emerald-700 mt-2">🕵️ +{FAKE_SPOTTED_BONUS}</p>}
      </div>
    </button>
  );
}

function ThinkingPanel({ title, info, open, setOpen }: { title: string; info: AIInfo; open: boolean; setOpen: (b: boolean) => void }) {
  const tools = info.trace ?? [];
  return (
    <div className="panel bg-gradient-to-b from-amber-800 to-amber-900 p-3 text-sm">
      <button className="w-full flex items-center justify-between gap-2 text-left" onClick={() => setOpen(!open)}>
        <span className="font-bold text-sky-100">🧠 {title}</span>
        <span className="flex items-center gap-1">
          {tools.map((t, i) => <span key={i} className="text-base" title={t.tool}>{TOOL_ICON[t.tool]?.icon ?? "🔧"}</span>)}
          <span className="text-xs text-sky-300 ml-1">{open ? "▲" : "▼"}</span>
        </span>
      </button>
      {open && (
        <div className="mt-3 flex flex-col gap-2 text-sky-100">
          {tools.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {tools.map((t, i) => (
                <div key={i} className="rounded-xl bg-sky-900/80 border border-sky-700/50 px-2 py-1.5 text-xs flex items-start gap-1.5 w-full">
                  <span className="text-lg leading-none">{TOOL_ICON[t.tool]?.icon ?? "🔧"}</span>
                  <span><b className="text-sky-200">{TOOL_ICON[t.tool]?.label ?? t.tool}</b> · {t.note}</span>
                </div>
              ))}
            </div>
          )}
          {info.reasoning && <p className="rounded-xl bg-white/10 px-3 py-2 italic">💭 &ldquo;{info.reasoning}&rdquo;</p>}
          {info.hidden && <p className="text-xs text-sky-300">🔒 Secret thoughts revealed when the haggle ends</p>}
          <p className="text-[12px] text-sky-300 flex flex-wrap gap-x-2">
            <span>{info.source === "gemini" ? `✨ Gemini${info.model ? ` · ${info.model.replace("google/", "")}` : ""}` : `🛟 Backup rules${info.error ? ` · ${info.error}` : ""}`}</span>
            {info.ms ? <span>⏱️ {(info.ms / 1000).toFixed(1)}s</span> : null}
            {info.corrected ? <span>🛡️ {info.corrected}</span> : null}
          </p>
        </div>
      )}
    </div>
  );
}

function Shelf({ shelf }: { shelf: ShelfItem[] }) {
  return (
    <div className="rounded-2xl bg-shelf border border-stone-950/80 p-3">
      <p className="text-xs font-bold text-amber-200 mb-2">Your shelf</p>
      {shelf.length === 0 ? <p className="text-sm text-amber-200/60 text-center py-2">Empty · buy something to sell later</p> : (
        <div className="grid grid-cols-4 wide:grid-cols-8 gap-2">
          {shelf.map((s) => (
            <div key={s.token} className={`relative rounded-xl p-1.5 text-center text-stone-900 ${s.isFake ? "bg-rose-200 ring-[3px] ring-rose-600" : `rarity-${rarityFor(s.trueValue)}`}`}>
              <ItemArt emoji={s.emoji} className="w-10 h-10 mx-auto text-3xl" />
              <div className="text-[12px] game-num">💰{fmt(s.paid)}</div>
              {s.restored && <span className="absolute -top-1 -left-1 text-base" title="Restored">✨</span>}
              {s.isFake && <span className="absolute -top-1.5 -right-1.5 text-[12px] font-black bg-rose-600 text-white rounded px-1">FAKE</span>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function GameOver({ won, score, best, stats, strikes, xpGain, player, sessionId, day, board, onShare, onReplay, onHome }: {
  won: boolean; score: number; best: number; stats: { fakesBought: number; fakesSpotted: number; deals: number }; strikes: number;
  xpGain: { before: number; after: number; parts: XpBreakdown[] } | null;
  player: string; sessionId: string; day: number; board: Run[]; onShare: (d: ShareData) => void; onReplay: () => void; onHome: () => void;
}) {
  const [rating, setRating] = useState(0);
  const [fun, setFun] = useState("");
  const [issue, setIssue] = useState("");
  const [sent, setSent] = useState(false);
  const [err, setErr] = useState("");
  const newBest = score > 0 && score >= best;

  async function send() {
    if (!rating) { setErr("Tap a star first"); return; }
    setErr("");
    try {
      await post("/api/log", { kind: "feedback", player, sessionId, data: { rating, fun: fun.slice(0, 500), issue: issue.slice(0, 500), won, score } });
      setSent(true);
    } catch { setErr("Couldn't send. Try again."); }
  }

  return (
    <div className="two-page animate-pop">
      <div className="flex flex-col gap-4">
      <div className="text-center">
        {won && <ItemArt emoji="👑" className="w-36 h-36 mx-auto animate-pop" />}
        <h2 className="game-title text-5xl mt-2">{won ? "Shop saved!" : strikes >= MAX_STRIKES ? "Too many fakes!" : "Out of business"}</h2>
        <div className="panel inline-flex flex-col items-center !rounded-3xl bg-gradient-to-b from-amber-300 to-amber-500 text-stone-900 px-8 py-3 mt-3">
          <span className="text-base font-bold">Final score</span>
          <span className="text-5xl game-num">{fmt(score)}</span>
        </div>
        <p className="on-scene text-lg mt-2">{newBest ? "New best score!" : `Best: ${fmt(best)}`}</p>
      </div>
      <div className="grid grid-cols-3 gap-2">
        <Tile icon="🤝" label="Deals" value={String(stats.deals)} />
        <Tile icon="🕵️" label="Spotted" value={String(stats.fakesSpotted)} tone="good" />
        <Tile icon="💔" label="Conned" value={String(stats.fakesBought)} tone={stats.fakesBought ? "bad" : undefined} />
      </div>
      {xpGain && <XpPanel gain={xpGain} />}
      <div className="grid grid-cols-2 gap-2">
        <button className="btn-primary" onClick={onReplay}>Play again</button>
        <button className="btn-secondary font-display text-xl" onClick={onHome}>Home</button>
        <button className="btn-go col-span-2" onClick={() => { sfx.tap(); onShare({
          kicker: won ? "I saved the shop!" : `Busted on day ${day}`, headline: fmt(score), good: won, icon: won ? "🏆" : strikes >= MAX_STRIKES ? "🚔" : "📉", player,
          caption: `${stats.deals} deals · ${stats.fakesSpotted} fakes spotted`,
          text: `${won ? "I saved the pawn shop" : `I went bust on day ${day}`} with a score of ${fmt(score)} in Haggle House! Can you beat me?\n${window.location.origin}`,
        }); }}>Share my run</button>
      </div>
      </div>
      <div className="flex flex-col gap-4">
      <div className="panel bg-gradient-to-b from-amber-800 to-amber-900 p-3">
        <p className="font-display text-xl text-center mb-2">Top runs</p>
        <Board board={board.slice(0, 5)} now />
      </div>

      <div className="rounded-2xl ticket p-4 flex flex-col gap-2">
        <p className="font-black text-center">How was it?</p>
        {sent ? <p className="text-emerald-700 text-center font-bold">Thanks!</p> : (
          <>
            <div className="flex justify-center gap-1" role="radiogroup" aria-label="Rating">
              {[1, 2, 3, 4, 5].map((n) => (
                <button key={n} onClick={() => { setRating(n); setErr(""); }} className={`text-3xl transition ${n <= rating ? "scale-110" : "opacity-30 grayscale"}`} aria-label={`${n} stars`}>⭐</button>
              ))}
            </div>
            <textarea className="rounded-xl border border-stone-300 p-2 text-sm" rows={2} placeholder="Most fun part?" value={fun} onChange={(e) => setFun(e.target.value)} />
            <textarea className="rounded-xl border border-stone-300 p-2 text-sm" rows={2} placeholder="Anything confusing or broken?" value={issue} onChange={(e) => setIssue(e.target.value)} />
            {err && <p className="text-rose-600 text-sm text-center">{err}</p>}
            <button className="btn-go" onClick={send}>Send</button>
          </>
        )}
      </div>
      </div>
    </div>
  );
}

// Today's daily crate on the home screen: play it, or see how you did.
function DailyCard({ daily, onOpen }: { daily: DailySave; onOpen: () => void }) {
  const [info, setInfo] = useState<{ num: number; left: string } | null>(null); // the clock only exists in the browser
  useEffect(() => {
    const tick = () => setInfo({ num: dailyNumber(), left: untilNextDaily() });
    tick();
    const t = setInterval(tick, 20_000);
    return () => clearInterval(t);
  }, []);
  const done = !!info && daily.last?.num === info.num;
  const live = daily.streak > 0 && !!info && !!daily.last && daily.last.num >= info.num - 1;
  return (
    <button onClick={onOpen} className={`panel text-left px-3 py-2 flex items-center gap-3 transition active:translate-y-0.5 ${done ? "bg-gradient-to-b from-amber-800 to-amber-900" : "bg-gradient-to-b from-rose-400 to-rose-700"} text-white`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src="/scenes/chest.png" alt="" className="w-16 h-14 object-contain" />
      <span className="flex-1">
        <span className="block font-display text-xl leading-tight drop-shadow-[0_2px_3px_rgba(0,0,0,0.65)]">Daily crate{info ? ` #${info.num}` : ""}</span>
        <span className="block text-[14px] font-bold leading-snug">{done ? `Done! Next one in ${info.left}` : "One try. The same crate for everyone."}</span>
      </span>
      <span className="text-right">
        {live && <span className="block font-display text-lg">🔥 {daily.streak}</span>}
        <span className="inline-block rounded-lg border border-stone-950/80 bg-yellow-300 text-stone-900 font-display text-base px-2.5">{done ? "Result" : "Play"}</span>
      </span>
    </button>
  );
}

// Your ten best runs on this phone. With `now`, the run you've just finished is highlighted.
function Board({ board, now }: { board: Run[]; now?: boolean }) {
  if (!board.length) return <p className="text-center font-bold text-sky-100 py-4">No runs yet. Finish a game to get on the board!</p>;
  const latest = now ? Math.max(...board.map((r) => r.at)) : 0;
  return (
    <ol className="flex flex-col gap-1.5">
      {board.map((r, i) => (
        <li key={r.at} className={`flex items-center gap-2 rounded-xl border border-stone-950/80 px-2 py-1 font-black ${r.at === latest ? "bg-yellow-300 text-stone-900" : "bg-stone-800 text-white"}`}>
          <span className="font-display text-lg w-7 text-center">{i + 1}</span>
          <span className="flex-1 min-w-0 truncate text-[15px]">{r.name}</span>
          <span className="text-[13px] shrink-0">{r.won ? "🏆 Saved" : `💔 Day ${r.day}`}</span>
          <span className="font-display text-lg shrink-0 w-16 text-right">{fmt(r.score)}</span>
        </li>
      ))}
    </ol>
  );
}

function ShopLevelCard({ xp }: { xp: number }) {
  const cur = levelFor(xp);
  const next = nextLevel(xp);
  return (
    <div className="panel bg-gradient-to-b from-amber-800 to-amber-900 p-3">
      <div className="flex items-center gap-3">
        <div className="text-4xl">{cur.emoji}</div>
        <div className="flex-1">
          <p className="text-sm text-stone-300">Your shop, level {cur.level}</p>
          <p className="text-xl font-display leading-tight">{cur.title}</p>
        </div>
        <div className="text-right text-xs font-black">{fmt(xp)} XP</div>
      </div>
      <div className="h-3 rounded-full bg-black/50 mt-2 overflow-hidden">
        <div className="h-full rounded-full bg-amber-400 transition-all duration-700" style={{ width: `${Math.round(levelProgress(xp) * 100)}%` }} />
      </div>
      <div className="flex justify-between mt-1.5 text-[12px] font-bold">
        <span>{LEVELS.map((l) => <span key={l.level} className={l.level <= cur.level ? "" : "opacity-30 grayscale"}>{l.emoji}</span>)}</span>
        <span>{next ? `Next: ${next.emoji} ${next.title} at ${fmt(next.xp)}` : "Max level! 🎉"}</span>
      </div>
      {cur.startBonus > 0 && <p className="text-[12px] font-bold mt-1">🎁 Perk: +{fmt(cur.startBonus)} starting cash</p>}
    </div>
  );
}

function XpPanel({ gain }: { gain: { before: number; after: number; parts: XpBreakdown[] } }) {
  const [shownXp, setShownXp] = useState(gain.before);
  const [celebrate, setCelebrate] = useState(false);
  const oldLevel = levelFor(gain.before);
  const newLevel = levelFor(gain.after);
  const leveledUp = newLevel.level > oldLevel.level;
  useEffect(() => {
    const t1 = setTimeout(() => setShownXp(gain.after), 400);
    const t2 = leveledUp ? setTimeout(() => { setCelebrate(true); sfx.win(); }, 1300) : undefined;
    return () => { clearTimeout(t1); if (t2) clearTimeout(t2); };
  }, [gain, leveledUp]);
  const lvl = levelFor(shownXp);
  const next = nextLevel(shownXp);
  return (
    <div className="panel bg-amber-900 p-3">
      <div className="flex flex-wrap justify-center gap-1.5">
        {gain.parts.map((p) => (
          <span key={p.label} className="rounded-full bg-amber-900/70 px-2 py-1 text-xs font-bold">{p.icon} +{fmt(p.xp)}</span>
        ))}
      </div>
      <div className="flex items-center justify-between mt-2 text-sm font-black">
        <span>{lvl.emoji} {lvl.title}</span>
        <span className="text-emerald-300">+{fmt(gain.after - gain.before)} XP</span>
      </div>
      <div className="h-4 rounded-full bg-white/10 mt-1 overflow-hidden">
        <div className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-amber-300 transition-all duration-1000 ease-out" style={{ width: `${Math.round(levelProgress(shownXp) * 100)}%` }} />
      </div>
      <p className="text-[12px] text-amber-200 mt-1 text-center">{next ? `${fmt(next.xp - shownXp)} XP to ${next.emoji} ${next.title}` : "Max level!"}</p>
      {unlockedBetween(gain.before, gain.after).length > 0 && (
        <p className="mt-2 rounded-xl ticket px-2 py-1 text-center text-sm font-bold">New style: {unlockedBetween(gain.before, gain.after).map((s) => s.name).join(", ")}</p>
      )}
      {celebrate && (
        <button className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-6 animate-pop" onClick={() => setCelebrate(false)}>
          <div className="relative w-full max-w-xs rounded-3xl bg-gradient-to-b from-amber-300 to-amber-500 text-stone-900 p-6 text-center shadow-2xl">
            <div className="text-3xl tracking-[0.3em]">🎉✨🎊</div>
            <p className="text-base font-semibold mt-2">Shop upgraded!</p>
            <div className="text-[90px] leading-none my-2 animate-bob">{newLevel.emoji}</div>
            <p className="text-sm font-bold opacity-70">Level {newLevel.level}</p>
            <p className="text-3xl font-black">{newLevel.title}</p>
            <p className="text-sm font-bold mt-2">🎁 {newLevel.perk}</p>
            <div className="flex justify-center gap-1 text-2xl mt-2">{newLevel.decor.map((d, i) => <ItemArt key={i} emoji={d} className="w-8 h-8" />)}</div>
            <p className="text-[12px] mt-3 opacity-70">Tap to continue</p>
          </div>
        </button>
      )}
    </div>
  );
}
