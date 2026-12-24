import type { Layer, ResolvedRecipe } from '../sound-engine';

type FlatLayer = Record<string, string | number | number[][]>;

const round = (value: number): number => Number(value.toPrecision(6));

/** 入れ子のレイヤーを、生成コードで読みやすい 1 段のオブジェクトにする */
function flatten(layer: Layer): FlatLayer {
  const flat: FlatLayer = { wave: layer.wave };
  const put = (key: string, value: number | undefined) => {
    if (value !== undefined) flat[key] = round(value);
  };
  const length = (layer.attack ?? 0) + (layer.hold ?? 0) + layer.decay;
  put('at', layer.at ?? 0);
  put('gain', layer.gain);
  put('attack', layer.attack);
  put('hold', layer.hold ?? 0);
  put('decay', layer.decay);
  if (layer.wave === 'noise') {
    put('rate', layer.rate);
  } else {
    put('freq', layer.freq);
    if (layer.freqEnd !== undefined) {
      put('freqEnd', layer.freqEnd);
      put('glide', layer.glide ?? length);
    }
    if (layer.steps) flat.steps = layer.steps.map((step) => step.map(round));
    if (layer.fm) {
      put('fmRatio', layer.fm.ratio);
      put('fmIndex', layer.fm.index);
      put('fmIndexEnd', layer.fm.indexEnd ?? 0.01);
      put('fmDecay', layer.fm.decay ?? length);
    }
  }
  if (layer.filter) {
    flat.filter = layer.filter.type;
    put('filterFreq', layer.filter.freq);
    put('filterFreqEnd', layer.filter.freqEnd ?? layer.filter.freq);
    put('filterGlide', layer.filter.glide ?? length);
    put('filterQ', layer.filter.q ?? 0.7);
  }
  return flat;
}

const literal = (value: FlatLayer[string]): string =>
  typeof value === 'string' ? `'${value}'` : JSON.stringify(value).replaceAll(',', ', ');

const object = (layer: FlatLayer): string =>
  `{ ${Object.entries(layer)
    .map(([key, value]) => `${key}: ${literal(value)}`)
    .join(', ')} }`;

/** 実際に使うプロパティだけを持つ型を書き出す */
function layerType(layers: FlatLayer[], indent: string): string {
  const keys = [...new Set(layers.flatMap(Object.keys))];
  return keys
    .map((key) => {
      const values = layers.map((layer) => layer[key]).filter((value) => value !== undefined);
      const optional = layers.some((layer) => layer[key] === undefined) ? '?' : '';
      let type = 'number';
      if (key === 'steps') type = 'number[][]';
      else if (typeof values[0] === 'string') type = [...new Set(values)].map((v) => `'${String(v)}'`).join(' | ');
      return `${indent}${key}${optional}: ${type};`;
    })
    .join('\n');
}

const indent = (code: string, spaces: number): string =>
  code
    .split('\n')
    .map((line) => (line ? ' '.repeat(spaces) + line : line))
    .join('\n');

const NOISE = `// 毎回同じ波形になるノイズを作る
const noise = ctx.createBufferSource();
noise.buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
const data = noise.buffer.getChannelData(0);
const every = RATE;
let seed = 0x9e3779b9;
let value = 0;
for (let i = 0; i < data.length; i++) {
  if (i % every === 0) {
    seed ^= seed << 13;
    seed ^= seed >>> 17;
    seed ^= seed << 5;
    value = (seed >>> 0) / 0x80000000 - 1;
  }
  data[i] = value;
}
noise.loop = true;
source = noise;`;

function toneCode(tones: FlatLayer[]): string {
  const some = (key: string) => tones.some((layer) => layer[key] !== undefined);
  const waves = new Set(tones.map((layer) => layer.wave));
  const pulses = [...waves].filter((wave) => wave === 'pulse12' || wave === 'pulse25');
  const lines = ['const osc = ctx.createOscillator();'];

  if (pulses.length > 0) {
    const duty = pulses.length === 2 ? "layer.wave === 'pulse12' ? 0.125 : 0.25" : pulses[0] === 'pulse12' ? '0.125' : '0.25';
    const pulse = [
      `const duty = ${duty};`,
      'const real = Float32Array.from({ length: 64 }, (_, n) => (n ? (2 / (n * Math.PI)) * Math.sin(n * Math.PI * duty) : 0));',
      'osc.setPeriodicWave(ctx.createPeriodicWave(real, new Float32Array(64)));',
    ].join('\n');
    if (pulses.length === waves.size) lines.push(pulse);
    else {
      const test = pulses.map((wave) => `layer.wave === '${String(wave)}'`).join(' || ');
      lines.push(`if (${test}) {\n${indent(pulse, 2)}\n} else {\n  osc.type = layer.wave;\n}`);
    }
  } else {
    lines.push('osc.type = layer.wave;');
  }

  lines.push('osc.frequency.setValueAtTime(freq, start);');
  if (some('freqEnd')) {
    lines.push('if (layer.freqEnd && layer.glide) osc.frequency.exponentialRampToValueAtTime(layer.freqEnd, start + layer.glide);');
  }
  if (some('steps')) {
    lines.push('for (const [at = 0, hz = 0] of layer.steps ?? []) osc.frequency.setValueAtTime(hz, start + at);');
  }
  if (some('fmRatio')) {
    const fm = [
      'const modulator = ctx.createOscillator();',
      'const depth = ctx.createGain();',
      'const modFreq = freq * layer.fmRatio;',
      'modulator.frequency.setValueAtTime(modFreq, start);',
      ...(some('freqEnd')
        ? ['if (layer.freqEnd && layer.glide) {\n  modulator.frequency.exponentialRampToValueAtTime(layer.freqEnd * layer.fmRatio, start + layer.glide);\n}']
        : []),
      'depth.gain.setValueAtTime(layer.fmIndex * modFreq, start);',
      'depth.gain.exponentialRampToValueAtTime(layer.fmIndexEnd * modFreq, start + layer.fmDecay);',
      'modulator.connect(depth).connect(osc.frequency);',
      'nodes.push(depth);',
      'sources.push(modulator);',
    ].join('\n');
    lines.push(`if (layer.fmRatio && layer.fmIndex && layer.fmIndexEnd && layer.fmDecay) {\n${indent(fm, 2)}\n}`);
  }
  return lines.join('\n');
}

function sourceCode(layers: FlatLayer[]): string {
  const noises = layers.filter((layer) => layer.wave === 'noise');
  const tones = layers.filter((layer) => layer.wave !== 'noise');
  const rate = noises.some((layer) => layer.rate !== undefined)
    ? 'layer.rate ? Math.max(1, Math.round(ctx.sampleRate / layer.rate)) : 1'
    : '1';
  const noise = NOISE.replace('RATE', rate);
  if (tones.length === 0) return `let source: AudioScheduledSourceNode;\n${noise}`;
  const freq = noises.length > 0 ? 'const freq = layer.freq ?? 440;\n' : 'const freq = layer.freq;\n';
  const tone = `${freq}${toneCode(tones)}\nsource = osc;`;
  if (noises.length === 0) return `let source: AudioScheduledSourceNode;\n${tone}`;
  return `let source: AudioScheduledSourceNode;\nif (layer.wave === 'noise') {\n${indent(noise, 2)}\n} else {\n${indent(tone, 2)}\n}`;
}

const FILTER = `let tail: AudioNode = source;
if (layer.filter && layer.filterFreq && layer.filterFreqEnd && layer.filterGlide && layer.filterQ) {
  const filter = ctx.createBiquadFilter();
  filter.type = layer.filter;
  filter.Q.value = layer.filterQ;
  filter.frequency.setValueAtTime(layer.filterFreq, start);
  filter.frequency.exponentialRampToValueAtTime(layer.filterFreqEnd, start + layer.filterGlide);
  tail = source.connect(filter);
  nodes.push(filter);
}`;

export interface GenerateOptions {
  /** 関数名。例: `playSuccessModern` */
  name: string;
  /** 関数の説明コメント */
  description: string;
}

/** 解決済みレシピを、依存なしで動く 1 つの TypeScript 関数に変換する */
export function generateCode(recipe: ResolvedRecipe, { name, description }: GenerateOptions): string {
  const layers = recipe.layers.map(flatten);
  const hasFilter = layers.some((layer) => layer.filter !== undefined);
  return `/**
 * ${description}
 * Plucklet で生成。クリックなどのユーザー操作の中で呼び出してください。
 * context を省略すると、書き出した関数どうしで 1 つの AudioContext を共有します。
 */
export function ${name}(context?: AudioContext): void {
  const shared = globalThis as typeof globalThis & { __pluckletContext?: AudioContext };
  const ctx = context ?? (shared.__pluckletContext ??= new AudioContext());
  if (ctx.state === 'suspended') void ctx.resume();

  const layers: Array<{
${layerType(layers, '    ')}
  }> = [
${layers.map((layer) => `    ${object(layer)},`).join('\n')}
  ];

  const lowpass = ctx.createBiquadFilter();
  lowpass.type = 'lowpass';
  lowpass.frequency.value = ${round(recipe.cutoff)};
  const output = ctx.createGain();
  output.gain.value = ${round(recipe.gain)};
  lowpass.connect(output).connect(ctx.destination);

  // 作ったばかりの AudioContext では、音の頭が欠けないよう余裕を持って予約する
  const now = ctx.currentTime + (ctx.currentTime === 0 ? 0.05 : (ctx.baseLatency || 0) + 0.003);
  const nodes: AudioNode[] = [lowpass, output];
  const sources: AudioScheduledSourceNode[] = [];
  let started = 0;

  for (const layer of layers) {
    const start = now + layer.at;
    const peak = start + layer.attack;
    const end = peak + layer.hold + layer.decay;

${indent(sourceCode(layers), 4)}
    sources.push(source);

${hasFilter ? `${indent(FILTER, 4)}\n\n` : ''}    const envelope = ctx.createGain();
    envelope.gain.setValueAtTime(0, start);
    envelope.gain.linearRampToValueAtTime(layer.gain, peak);
    envelope.gain.setValueAtTime(layer.gain, peak + layer.hold);
    envelope.gain.exponentialRampToValueAtTime(layer.gain * 0.001, end);
    envelope.gain.linearRampToValueAtTime(0, end + 0.004);
    ${hasFilter ? 'tail' : 'source'}.connect(envelope).connect(lowpass);
    nodes.push(envelope);

    for (const s of sources.slice(started)) {
      s.start(start);
      s.stop(end + 0.004);
    }
    started = sources.length;
  }

  // 鳴り終わったらすべてのノードを切り離す
  let remaining = sources.length;
  for (const source of sources) {
    source.onended = () => {
      if (--remaining === 0) for (const node of [...sources, ...nodes]) node.disconnect();
    };
  }
}
`;
}
