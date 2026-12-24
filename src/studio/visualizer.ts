import { sounds } from '../sound-engine';
import { h } from './dom';
import { THEME_META } from './meta';

type Mode = 'scope' | 'spectrum';

const MIN_HZ = 40;
const MAX_HZ = 20000;
const BARS = 72;
/** 単音のピークは 0.5 以下なので、画面を使い切るよう拡大して描く */
const SCOPE_GAIN = 2.4;
const SILENCE = 0.0008;

export function createVisualizer(): HTMLElement {
  const canvas = h('canvas', { attrs: { role: 'img', 'aria-label': '再生中の音の波形' } });
  const g = canvas.getContext('2d')!;
  let mode: Mode = 'scope';
  let analyser: AnalyserNode | null = null;
  let time = new Float32Array(0);
  let bins = new Uint8Array(0);
  let frame = 0;
  let activeUntil = 0;
  let width = 0;
  let height = 0;
  let loudest = 0;
  /** 直近の音で最も大きかった瞬間。短い音でも形を確かめられるよう、鳴り終わったあとに残す */
  let heldScope: number[] = [];
  const heldBars = new Float32Array(BARS);
  const bars = new Float32Array(BARS);

  const accent = () => THEME_META[sounds.theme].accent;

  const drawGrid = () => {
    g.clearRect(0, 0, width, height);
    g.strokeStyle = 'rgba(255, 255, 255, 0.07)';
    g.fillStyle = 'rgba(255, 255, 255, 0.5)';
    g.font = '10px ui-monospace, monospace';
    g.lineWidth = 1;
    g.beginPath();
    if (mode === 'scope') {
      for (let i = 1; i < 8; i++) {
        const x = Math.round((width * i) / 8) + 0.5;
        g.moveTo(x, 0);
        g.lineTo(x, height);
      }
      for (let i = 1; i < 4; i++) {
        const y = Math.round((height * i) / 4) + 0.5;
        g.moveTo(0, y);
        g.lineTo(width, y);
      }
    } else {
      for (const hz of [100, 1000, 10000]) {
        const x = Math.round((Math.log(hz / MIN_HZ) / Math.log(MAX_HZ / MIN_HZ)) * width) + 0.5;
        g.moveTo(x, 0);
        g.lineTo(x, height);
        g.fillText(hz >= 1000 ? `${hz / 1000}k` : String(hz), x + 4, 12);
      }
    }
    g.stroke();
  };

  const strokeScope = (points: number[], alpha: number) => {
    g.globalAlpha = alpha;
    g.strokeStyle = accent();
    g.lineWidth = 1.75;
    g.lineJoin = 'round';
    g.beginPath();
    if (points.length === 0) {
      g.moveTo(0, height / 2);
      g.lineTo(width, height / 2);
    }
    points.forEach((value, i) => {
      const y = height / 2 - Math.max(-1, Math.min(1, value * SCOPE_GAIN)) * (height / 2 - 4);
      const x = (i / (points.length - 1)) * width;
      if (i === 0) g.moveTo(x, y);
      else g.lineTo(x, y);
    });
    g.stroke();
    g.globalAlpha = 1;
  };

  const fillBars = (values: Float32Array, alpha: number) => {
    g.globalAlpha = alpha;
    g.fillStyle = accent();
    const step = width / BARS;
    values.forEach((value, i) => g.fillRect(i * step + 0.5, height - value * (height - 16), step - 1.5, value * (height - 16)));
    g.globalAlpha = 1;
  };

  const drawIdle = () => {
    drawGrid();
    if (mode === 'scope') strokeScope(heldScope, 0.4);
    else fillBars(heldBars, 0.35);
  };

  /** 立ち上がりのゼロ交差から描き始め、波形が横に流れて見えるのを防ぐ */
  const scopePoints = (): number[] => {
    const span = Math.floor(time.length / 2);
    let start = 0;
    while (start < span && !(time[start]! <= 0 && time[start + 1]! > 0)) start++;
    if (start === span) start = 0;
    return Array.from(time.subarray(start, start + span));
  };

  const readBars = (sampleRate: number) => {
    const nyquist = sampleRate / 2;
    for (let i = 0; i < BARS; i++) {
      const from = MIN_HZ * (MAX_HZ / MIN_HZ) ** (i / BARS);
      const to = MIN_HZ * (MAX_HZ / MIN_HZ) ** ((i + 1) / BARS);
      const first = Math.min(bins.length - 1, Math.round((from / nyquist) * bins.length));
      const last = Math.max(first + 1, Math.round((to / nyquist) * bins.length));
      let max = 0;
      for (let j = first; j < last; j++) max = Math.max(max, bins[j] ?? 0);
      bars[i] = max / 255;
    }
  };

  const draw = () => {
    frame = 0;
    if (!analyser) return;
    analyser.getFloatTimeDomainData(time);
    analyser.getByteFrequencyData(bins);
    let peak = 0;
    for (const value of time) peak = Math.max(peak, Math.abs(value));
    readBars(analyser.context.sampleRate);
    const points = scopePoints();
    // 音が窓の端に入った瞬間ではなく、画面に最も大きく映る瞬間を残す
    const energy = points.reduce((sum, value) => sum + value * value, 0);
    if (energy > loudest) {
      loudest = energy;
      heldScope = points;
    }
    bars.forEach((value, i) => (heldBars[i] = Math.max(heldBars[i]!, value)));

    if (peak < SILENCE && performance.now() > activeUntil) {
      drawIdle();
      return; // 無音になったら描画ループを止める
    }
    drawGrid();
    if (mode === 'scope') {
      strokeScope(points, 1);
    } else {
      fillBars(heldBars, 0.22);
      fillBars(bars, 1);
    }
    frame = requestAnimationFrame(draw);
  };

  sounds.on('play', ({ duration }) => {
    if (!analyser || analyser.context !== sounds.context) {
      analyser = sounds.createAnalyser({ fftSize: 4096, smoothingTimeConstant: 0.6, minDecibels: -95, maxDecibels: -25 });
      if (!analyser) return;
      time = new Float32Array(2048);
      bins = new Uint8Array(analyser.frequencyBinCount);
    }
    loudest = 0;
    heldBars.fill(0);
    activeUntil = performance.now() + duration * 1000 + 200;
    if (!frame) frame = requestAnimationFrame(draw);
  });
  sounds.on('change', () => {
    if (!frame) drawIdle();
  });

  new ResizeObserver(() => {
    const ratio = window.devicePixelRatio || 1;
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    canvas.width = Math.round(width * ratio);
    canvas.height = Math.round(height * ratio);
    g.setTransform(ratio, 0, 0, ratio, 0, 0);
    drawIdle();
  }).observe(canvas);

  const buttons = (['scope', 'spectrum'] as const).map((value) =>
    h('button', {
      text: value === 'scope' ? '波形' : 'スペクトラム',
      attrs: { type: 'button', 'aria-pressed': String(value === mode) },
      on: {
        click: () => {
          mode = value;
          buttons.forEach((button, i) => button.setAttribute('aria-pressed', String((i === 0) === (mode === 'scope'))));
          canvas.setAttribute('aria-label', mode === 'scope' ? '再生中の音の波形' : '再生中の音の周波数スペクトラム');
          if (!frame) drawIdle();
        },
      },
    }),
  );
  return h('div', { class: 'visualizer' }, canvas, h('div', { class: 'segmented', attrs: { role: 'group', 'aria-label': '表示の切り替え' } }, ...buttons));
}
