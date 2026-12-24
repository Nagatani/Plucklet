// ブラウザ内で読み込む測定関数。BS.1770 の K 特性（48 kHz 用係数）を使う。

export const SAMPLE_RATE = 48000;

/** 役割ごとの目標ラウドネス（DESIGN.md §5） */
export const TARGETS = { whisper: -40, frequent: -33, action: -28, notice: -24, triumph: -22 };

function biquad(x, [b0, b1, b2, a1, a2]) {
  const y = new Float64Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    y[i] = b0 * x[i] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = y[i];
  }
  return y;
}

/** 100 ms 窓の K 特性ラウドネスの最大値（dB） */
export function loudness(samples) {
  const shelf = [1.53512485958697, -2.69169618940638, 1.19839281085285, -1.69065929318241, 0.73248077421585];
  const highpass = [1, -2, 1, -1.99004745483398, 0.99007225036621];
  const k = biquad(biquad(samples, shelf), highpass);
  const size = Math.round(SAMPLE_RATE * 0.1);
  let sum = 0, max = 0;
  for (let i = 0; i < k.length; i++) {
    sum += k[i] ** 2;
    if (i >= size) sum -= k[i - size] ** 2;
    max = Math.max(max, sum);
  }
  return -0.691 + 10 * Math.log10(max / size + 1e-20);
}

export const peak = (samples) => samples.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
