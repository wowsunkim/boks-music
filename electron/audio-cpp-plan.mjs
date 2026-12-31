// Instrumental scores on audio.cpp. With the engine's own planner settings the instrumental LoRA often repeats the
// same few bars and does not end, so the score is written first (stop_after=abc), checked here, and only a sound one
// is rendered. Songs with vocals are not affected.
import {parseScore} from './score.mjs';

export const PLAN_ATTEMPTS = 4;
const MIN_VARIETY = .4, MIN_LENGTH = .5, UNUSABLE_VARIETY = .2;
const rest = bar => !/[A-Ga-g]/.test(bar.replace(/"[^"]*"/g, ''));

// Header lines, then blocks of one `V: Vocal` part and its `V: Ins` part, with the section comments before them.
function readBlocks(abc) {
  const lines = abc.replace(/\r/g, '').trimEnd().split('\n'), start = lines.findIndex(line => /^K:/.test(line)) + 1;
  const blocks = []; let comments = [], section = '', current = null;
  for (const line of lines.slice(start)) {
    if (/^%/.test(line)) { comments.push(line); section = line.replace(/^%+\s*/, '').trim(); current = null; continue; }
    if (/^V: ?Vocal\s*$/.test(line)) { current = {section, lines:[...comments, line]}; comments = []; blocks.push(current); continue; }
    if (current) current.lines.push(line);
  }
  return {header:lines.slice(0, start), blocks};
}
const write = ({header, blocks}) => [...header, ...blocks.flatMap(block => block.lines)].join('\n') + '\n';
const durations = (header, block) => {
  const parsed = parseScore(write({header, blocks:[block]}));
  return {seconds:parsed.duration, voices:block.lines.filter(line => /^V:/.test(line)).length};
};
const splitBars = line => line.replace(/\|\s*$/, '').split('|').flatMap(bar => { const many = /^\s*Z(\d+)\s*$/.exec(bar); return many ? Array(Number(many[1])).fill('Z') : [bar]; });
const isMusic = line => !/^(%|[A-Za-z]:)/.test(line) && line.trim() !== '';

// Every note of the bar becomes a rest of the same length; chord symbols stay where they were.
const silence = bar => bar.replace(/("[^"]*")|(?:\^\^|__|\^|_|=)?[A-Ga-g][,']*(\d*\/*\d*)-?/g, (all, chord, length) => chord ?? 'z' + length);
// The vocal part of an instrumental must be silent. Its melody goes to the instrument where that one rests.
function silenceVocal(block) {
  const music = block.lines.map((line, index) => isMusic(line) ? index : -1).filter(index => index >= 0);
  if (music.length !== 2) return block;
  const [vocal, ins] = music.map(index => splitBars(block.lines[index]));
  if (vocal.every(rest)) return block;
  if (vocal.length === ins.length) {
    const moved = vocal.map((bar, index) => !rest(bar) && rest(ins[index]));
    vocal.forEach((bar, index) => {
      if (!moved[index]) return;
      const melody = bar.replace(/"[^"]*"/g, '').trim();
      ins[index] = moved[index + 1] ? melody : melody.replace(/-\s*$/, '');
    });
  }
  const lines = [...block.lines];
  lines[music[0]] = vocal.map(silence).join('|') + '|'; lines[music[1]] = ins.join('|') + '|';
  return {...block, lines};
}

// → {abc, seconds, variety, problem}: the score within `limit` seconds with a silent vocal part, and what is wrong with it.
export function reviewInstrumentalPlan(abc, limit) {
  const {header, blocks} = readBlocks(String(abc || ''));
  const timed = blocks.map(block => ({...block, ...durations(header, block)})).filter(block => block.voices === 2 && block.seconds > 0);
  // A plan cut off by the token limit ends inside a block.
  if (blocks.length > 1 && timed.at(-1) && !/\|\s*$/.test(timed.at(-1).lines.at(-1))) timed.pop();
  const total = list => list.reduce((sum, block) => sum + block.seconds, 0);
  let kept = timed;
  if (total(timed) > limit) {
    // Keep the ending: the last outro blocks, up to a sixth of the song, follow the last block that fits.
    const ending = [];
    for (let index = timed.length - 1; index > 0 && timed[index].section === 'outro'; index--) {
      if (total(ending) + timed[index].seconds > limit / 6) break;
      ending.unshift(timed[index]);
    }
    const body = [];
    for (const block of timed.slice(0, timed.length - ending.length)) { if (total(body) + block.seconds + total(ending) > limit) break; body.push(block); }
    if (ending.length && !ending[0].lines[0].startsWith('%')) ending[0] = {...ending[0], lines:['% outro', ...ending[0].lines]};
    kept = [...body, ...ending];
  }
  kept = kept.map(silenceVocal);
  const bars = kept.flatMap(block => { const music = block.lines.filter(isMusic); return music.length === 2 ? splitBars(music[1]) : []; }).filter(bar => !rest(bar));
  const variety = bars.length ? new Set(bars.map(bar => bar.trim())).size / bars.length : 0, seconds = total(kept);
  return {abc:write({header, blocks:kept}), seconds, variety, problem:variety < MIN_VARIETY ? 'repetitive' : seconds < limit * MIN_LENGTH ? 'short' : null};
}

// writePlan({seed,options}) → ABC text. Tries again with another seed when a plan loops or ends too early, then takes the best.
export async function planInstrumental({limit, seed, writePlan, onAttempt = () => {}}) {
  let penalty = limit <= 120 ? 1.015 : limit <= 180 ? 1.0125 : 1.01, best = null;
  for (let attempt = 0; attempt < PLAN_ATTEMPTS; attempt++) {
    onAttempt(attempt + 1, best);
    const planSeed = (seed + attempt * 7919) % 2147483647;
    const abc = await writePlan({seed:planSeed, attempt, options:{abc_repetition_penalty:penalty.toFixed(4), abc_penalty_window:400, abc_max_tokens:Math.min(4096, limit * 12)}});
    const plan = {...reviewInstrumentalPlan(abc, limit), seed:planSeed, attempts:attempt + 1};
    const score = value => Math.min(value.variety, MIN_VARIETY) * Math.min(1, value.seconds / limit);
    if (!best || score(plan) > score(best)) best = plan;
    if (!plan.problem) return {...plan, attempts:attempt + 1};
    penalty += plan.problem === 'repetitive' ? .004 : -.003;
  }
  if (best.variety < UNUSABLE_VARIETY || best.seconds < 20) throw new Error('같은 구간만 반복되는 악보가 계속 나와 생성을 멈췄습니다. 스타일을 조금 바꿔 다시 시도하세요.');
  return {...best, attempts:PLAN_ATTEMPTS};
}
// YuE2 writes 25 music tokens for each second; the allowance lets the last notes ring out.
export const semanticTokenLimit = seconds => Math.min(9000, Math.ceil((seconds + 15) * 25));
