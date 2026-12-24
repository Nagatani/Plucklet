/**
 * Web Audio の呼び出しを記録するだけの偽物。
 * 音は出さず、ノードの接続・予約・解放が正しいかを検証するために使う。
 */
export interface ParamEvent {
  type: 'set' | 'linear' | 'exponential' | 'target';
  value: number;
  time: number;
}

export class FakeParam {
  value = 0;
  events: ParamEvent[] = [];
  #record(type: ParamEvent['type'], value: number, time: number) {
    if (!Number.isFinite(value) || !Number.isFinite(time)) throw new TypeError('non-finite');
    if (type === 'exponential' && value <= 0) throw new RangeError('exponential ramp to <= 0');
    this.events.push({ type, value, time });
    return this;
  }
  setValueAtTime(value: number, time: number) {
    return this.#record('set', value, time);
  }
  linearRampToValueAtTime(value: number, time: number) {
    return this.#record('linear', value, time);
  }
  exponentialRampToValueAtTime(value: number, time: number) {
    return this.#record('exponential', value, time);
  }
  setTargetAtTime(value: number, time: number) {
    return this.#record('target', value, time);
  }
}

export class FakeNode {
  outputs: (FakeNode | FakeParam)[] = [];
  disconnected = false;
  type = '';
  buffer: FakeBuffer | null = null;
  loop = false;
  startTime: number | null = null;
  stopTime: number | null = null;
  onended: (() => void) | null = null;
  wave: Float32Array | null = null;
  gain = new FakeParam();
  frequency = new FakeParam();
  Q = new FakeParam();
  threshold = new FakeParam();
  knee = new FakeParam();
  ratio = new FakeParam();
  attack = new FakeParam();
  release = new FakeParam();
  constructor(readonly kind: string) {}
  connect<T extends FakeNode | FakeParam>(target: T): T {
    this.outputs.push(target);
    return target;
  }
  disconnect() {
    this.disconnected = true;
  }
  setPeriodicWave(wave: Float32Array) {
    this.wave = wave;
  }
  start(time: number) {
    this.startTime = time;
  }
  stop(time: number) {
    this.stopTime = time;
  }
}

class FakeBuffer {
  readonly data: Float32Array;
  constructor(readonly length: number) {
    this.data = new Float32Array(length);
  }
  getChannelData() {
    return this.data;
  }
}

export class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  static initialState = 'running';
  sampleRate = 8000;
  static initialTime = 0;
  currentTime = FakeAudioContext.initialTime;
  state = FakeAudioContext.initialState;
  destination = new FakeNode('destination');
  nodes: FakeNode[] = [];
  #resumers: (() => void)[] = [];

  constructor() {
    FakeAudioContext.instances.push(this);
  }
  #node(kind: string) {
    const node = new FakeNode(kind);
    this.nodes.push(node);
    return node;
  }
  createGain() {
    return this.#node('gain');
  }
  createOscillator() {
    return this.#node('oscillator');
  }
  createBiquadFilter() {
    return this.#node('filter');
  }
  createBufferSource() {
    return this.#node('buffer');
  }
  createDynamicsCompressor() {
    return this.#node('compressor');
  }
  createBuffer(_channels: number, length: number) {
    return new FakeBuffer(length);
  }
  createPeriodicWave(real: Float32Array) {
    return real;
  }
  resume() {
    if (this.state === 'running') return Promise.resolve();
    return new Promise<void>((resolve) => this.#resumers.push(resolve));
  }
  /** ユーザー操作で再生が許可された状態にする */
  async allow() {
    this.state = 'running';
    for (const resolve of this.#resumers.splice(0)) resolve();
    for (let i = 0; i < 5; i++) await Promise.resolve();
  }
  async close() {
    this.state = 'closed';
  }

  get sources() {
    return this.nodes.filter((node) => node.startTime !== null);
  }
  /** 時刻を進め、停止時刻を過ぎた音源の `ended` を発火する */
  advance(seconds: number) {
    this.currentTime += seconds;
    for (const source of this.sources) {
      if (source.stopTime !== null && source.stopTime <= this.currentTime) {
        const handler = source.onended;
        source.onended = null;
        handler?.();
      }
    }
  }
}

export const asContext = (ctx: FakeAudioContext) => ctx as unknown as AudioContext;
