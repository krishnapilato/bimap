/** How long each letter takes to come and to go, how long a word is left to be read, and the breath before the next, in milliseconds. */
const KEY = 75;
const RUB = 35;
const READ = 2200;
const BREATH = 350;

/** What the typewriter shows of a word, and for how long. */
interface Stroke { word: string; text: string; rest: number }

/** Writes one word after the other, for ever: the first is there at once, and each goes faster than it came. */
export function* typewriter(words: readonly string[]): Generator<Stroke, never> {
  for (let turn = 0; ; turn++) {
    const word = words[turn % words.length] ?? '';
    for (let shown = turn ? 1 : word.length; shown <= word.length; shown++) yield { word, text: word.slice(0, shown), rest: shown < word.length ? KEY : READ };
    for (let shown = word.length - 1; shown >= 0; shown--) yield { word, text: word.slice(0, shown), rest: shown ? RUB : BREATH };
  }
}
