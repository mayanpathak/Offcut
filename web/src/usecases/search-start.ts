// V6.8 (QT2, D-886; plan §10): what the stock search box starts with: the word
// the person clicked and the words of meaning right beside it, three at most.
// A whole part of a sentence, as before, finds little: Pixabay looks for every
// word, and what a clip shows is rarely in the small ones. The person types
// over it as they like. Loaded with the "Stock" tab only.

import type { WordIdx } from "../gen/domain";
import { useClipStore } from "../state/clip-store";
import { wordAt } from "./replace-all";
import { SEARCH_CHARS } from "./stock";

/** At most this many words, the clicked one among them. */
const MOST_WORDS = 3;

/** English words that say nothing a clip could show. A word with an apostrophe is looked up without what follows it. */
const LITTLE = new Set(
  `a an the this that these those i me my mine you your yours he him his she her hers it its we us our ours they them their theirs myself yourself itself themselves
  who whom whose which what when where why how and or but nor so yet if then than as because while until since though although unless whether
  of in on at to from by with without for about into onto over under out up down off through between among against during before after across around behind beyond along near toward towards per via
  am is are was were be been being do does did done doing have has had having can could will would shall should may might must ain isn aren wasn weren don doesn didn won wouldn couldn shouldn hasn haven hadn cannot gonna wanna gotta
  get gets got getting gotten go goes going went gone come comes came coming make makes made making take takes took taken taking put puts putting let lets say says said saying know knows knew known think thinks thought want wants wanted
  need needs needed see sees saw seen look looks looked looking like likes liked try tries tried trying keep keeps kept give gives gave given giving tell tells told feel feels felt seem seems seemed become becomes became use uses used using
  mean means meant happen happens happened start starts started live lives lived call calls called refer refers referred find finds found
  not no yes yeah okay ok oh um uh well just really very too also even only still again already almost always never ever maybe perhaps probably actually basically literally obviously finally quite pretty rather enough together instead now here there today ago away back
  all any some many much more most less least few lot lots bit both each every either neither other others another such own same one ones else
  thing things stuff something anything everything nothing someone anyone everyone nobody somebody everybody way ways kind kinds sort sorts
  whereas usually especially apparently soon able whole bunch
  good great better best bad worse worst nice`.split(/\s+/u),
);

/** Punctuation at a word's end: what follows is about something else. */
const ENDS = /[,;:.!?…–—]["'”’)\]]*$/u;

/** `text` without what stands around it; the vowel signs of Hindi and its like are letters' own (`\p{M}`). */
const bare = (text: string): string => text.replaceAll("\u2019", "'").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{M}\p{N}]+$/gu, "");
const says = (text: string): boolean => bare(text) !== "" && !LITTLE.has(bare(text).toLowerCase().split("'")[0] ?? "");

/** The list is English: of a word in another script nobody can tell here whether it is small. */
const isKnown = (text: string): boolean => /\p{Script=Latin}|\p{N}/u.test(text);

/** The start for a click on `texts[clicked]`; "" when no word near it says anything. */
export function startAround(texts: readonly string[], clicked: number): string {
  const said = (i: number): string => texts[i] ?? "";
  // After a small word its own is looked for: first the one that follows, then the one before.
  let at = clicked;
  while (at < texts.length && !says(said(at)) && !ENDS.test(said(at))) {
    at += 1;
  }
  if (!says(said(at))) {
    at = clicked;
    while (at > 0 && !says(said(at)) && !ENDS.test(said(at - 1))) {
      at -= 1;
    }
  }
  if (!says(said(at))) {
    return "";
  }
  // Such a word stands alone, and is no neighbour.
  if (!isKnown(said(at))) {
    return bare(said(at));
  }
  const joins = (text: string): boolean => says(text) && isKnown(text);
  const from = (start: number, end: number): string => texts.slice(start, end).map(bare).join(" ");
  const isRoom = (start: number, end: number): boolean => end - start <= MOST_WORDS && [...from(start, end)].length <= SEARCH_CHARS;
  let [start, end] = [at, at + 1];
  while (end < texts.length && !ENDS.test(said(end - 1)) && joins(said(end)) && isRoom(start, end + 1)) {
    end += 1;
  }
  while (start > 0 && !ENDS.test(said(start - 1)) && joins(said(start - 1)) && isRoom(start - 1, end)) {
    start -= 1;
  }
  return from(start, end);
}

/** The start for a click on `word` of the open short, with the captions' own words; "" when there is none. */
export function startOf(word: WordIdx): string {
  const { transcript, edit } = useClipStore.getState();
  const texts = (transcript?.words ?? []).map(({ text }, i) => edit.word_edits[wordAt(i)] ?? text);
  return startAround(texts, word);
}
