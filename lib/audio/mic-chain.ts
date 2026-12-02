export type MicPreset = 'raw' | 'broadcast' | 'podcast';

export interface MicChainOptions {
  preset: MicPreset;
  noiseGateDb?: number; // default -48 dB
  gain?: number;
}

export interface MicChainHandle {
  context: AudioContext;
  outputStream: MediaStream;
  analyser: AnalyserNode;
  setPreset: (preset: MicPreset) => void;
  setNoiseGateDb: (db: number) => void;
  getMeterLevel: () => { db: number; normalized: number; clipping: boolean; gateOpen: boolean };
  dispose: () => void;
}

/**
 * OBS-grade real-time vocal processing chain using Web Audio API:
 * Source -> HighPass (90Hz) -> LowMidScoop (420Hz) -> Presence (3.8kHz)
 *        -> DynamicsCompressor -> MakeupGain -> NoiseGate -> Limiter (-1dB) -> Analyser -> Destination
 */
export function createStudioMicChain(
  inputStream: MediaStream,
  options: MicChainOptions = { preset: 'broadcast', noiseGateDb: -62, gain: 1.5 }
): MicChainHandle {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();

  const source = ctx.createMediaStreamSource(inputStream);

  // 1. High-Pass Filter (cuts desk rumble & plosive sub-bass)
  const highpass = ctx.createBiquadFilter();
  highpass.type = 'highpass';
  highpass.frequency.value = 90;

  // 2. Low-Mid Scoop (reduces boxy room resonance)
  const lowMid = ctx.createBiquadFilter();
  lowMid.type = 'peaking';
  lowMid.frequency.value = 420;
  lowMid.Q.value = 1.4;
  lowMid.gain.value = -3.5;

  // 3. Vocal Presence Boost (clarity & articulation)
  const presence = ctx.createBiquadFilter();
  presence.type = 'peaking';
  presence.frequency.value = 3800;
  presence.Q.value = 1.1;
  presence.gain.value = 2.5;

  // 4. Warmth shelf (for podcast preset)
  const warmth = ctx.createBiquadFilter();
  warmth.type = 'lowshelf';
  warmth.frequency.value = 180;
  warmth.gain.value = 0;

  // 5. Compressor
  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -24;
  compressor.knee.value = 12;
  compressor.ratio.value = 4;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.14;

  // 6. Makeup Gain
  const makeup = ctx.createGain();
  makeup.gain.value = options.gain ?? 1.5;

  // 7. Soft Noise Gate (envelope controlled via analyser polling)
  const gateGain = ctx.createGain();
  gateGain.gain.value = 1;

  // 8. Brickwall Limiter (-1 dB ceiling so mic never clips)
  const limiter = ctx.createDynamicsCompressor();
  limiter.threshold.value = -1.2;
  limiter.knee.value = 0;
  limiter.ratio.value = 20;
  limiter.attack.value = 0.001;
  limiter.release.value = 0.05;

  // Pre-gate analyser for RMS level + gate detection
  const preAnalyser = ctx.createAnalyser();
  preAnalyser.fftSize = 1024;
  preAnalyser.smoothingTimeConstant = 0.65;

  // Post-chain analyser for live VU meter
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 1024;
  analyser.smoothingTimeConstant = 0.7;

  const destination = ctx.createMediaStreamDestination();

  // Wire chain
  source.connect(highpass);
  highpass.connect(lowMid);
  lowMid.connect(warmth);
  warmth.connect(presence);
  presence.connect(compressor);
  compressor.connect(makeup);
  makeup.connect(preAnalyser);
  preAnalyser.connect(gateGain);
  gateGain.connect(limiter);
  limiter.connect(analyser);
  analyser.connect(destination);

  let currentPreset: MicPreset = options.preset;
  let gateThresholdDb = options.noiseGateDb ?? -62;
  let isGateOpen = true;
  let lastVoiceTs = performance.now();
  const preBuf = new Float32Array(preAnalyser.fftSize);
  const postBuf = new Float32Array(analyser.fftSize);

  const applyPreset = (preset: MicPreset) => {
    currentPreset = preset;
    if (preset === 'raw') {
      highpass.frequency.value = 20;
      lowMid.gain.value = 0;
      warmth.gain.value = 0;
      presence.gain.value = 0;
      compressor.ratio.value = 1;
      makeup.gain.value = 1.0;
    } else if (preset === 'podcast') {
      highpass.frequency.value = 85;
      lowMid.gain.value = -4.2;
      warmth.gain.value = 3.0;
      presence.gain.value = 3.2;
      compressor.threshold.value = -26;
      compressor.ratio.value = 5;
      makeup.gain.value = 1.8;
    } else {
      // broadcast
      highpass.frequency.value = 95;
      lowMid.gain.value = -3.5;
      warmth.gain.value = 0.8;
      presence.gain.value = 2.4;
      compressor.threshold.value = -23;
      compressor.ratio.value = 4;
      makeup.gain.value = 1.55;
    }
  };

  applyPreset(options.preset);

  // Smooth noise gate with 380ms hold time & gentle floor (0.25) so speech never chops or drops out
  const gateTimer = window.setInterval(() => {
    if (currentPreset === 'raw' || gateThresholdDb <= -72) {
      isGateOpen = true;
      gateGain.gain.setTargetAtTime(1, ctx.currentTime, 0.015);
      return;
    }
    preAnalyser.getFloatTimeDomainData(preBuf);
    let sum = 0;
    for (let i = 0; i < preBuf.length; i++) sum += preBuf[i] * preBuf[i];
    const rms = Math.sqrt(sum / preBuf.length);
    const db = rms > 1e-6 ? 20 * Math.log10(rms) : -100;
    const now = performance.now();

    if (db >= gateThresholdDb) {
      lastVoiceTs = now;
      isGateOpen = true;
      gateGain.gain.setTargetAtTime(1, ctx.currentTime, 0.008);
    } else if (now - lastVoiceTs > 380 && db < gateThresholdDb - 4) {
      isGateOpen = false;
      gateGain.gain.setTargetAtTime(0.25, ctx.currentTime, 0.14);
    }
  }, 25);

  const getMeterLevel = () => {
    analyser.getFloatTimeDomainData(postBuf);
    let sum = 0;
    let peak = 0;
    for (let i = 0; i < postBuf.length; i++) {
      const v = Math.abs(postBuf[i]);
      if (v > peak) peak = v;
      sum += v * v;
    }
    const rms = Math.sqrt(sum / postBuf.length);
    const db = rms > 1e-6 ? 20 * Math.log10(rms) : -90;
    const normalized = Math.max(0, Math.min(1, (db + 60) / 60));
    return {
      db: Math.round(db),
      normalized,
      clipping: peak >= 0.96,
      gateOpen: isGateOpen,
    };
  };

  const dispose = () => {
    window.clearInterval(gateTimer);
    ctx.close().catch(() => {});
  };

  return {
    context: ctx,
    outputStream: destination.stream,
    analyser,
    setPreset: applyPreset,
    setNoiseGateDb: (db: number) => {
      gateThresholdDb = db;
    },
    getMeterLevel,
    dispose,
  };
}

/**
 * Offline Broadcast Mastering + -14 LUFS Normalization for MP4 export.
 */
export async function masterAudioBufferOffline(
  inputBuffer: AudioBuffer,
  preset: 'raw' | 'broadcast' | 'podcast' | 'studio-ai',
  normalizeLufs = true,
  volume = 1
): Promise<AudioBuffer> {
  const offline = new OfflineAudioContext(
    inputBuffer.numberOfChannels,
    inputBuffer.length,
    inputBuffer.sampleRate
  );
  const src = offline.createBufferSource();
  src.buffer = inputBuffer;

  const gainNode = offline.createGain();
  gainNode.gain.value = Math.max(0, Math.min(2, volume));

  if (preset === 'raw') {
    src.connect(gainNode);
    gainNode.connect(offline.destination);
  } else {
    const highpass = offline.createBiquadFilter();
    highpass.type = 'highpass';
    highpass.frequency.value = preset === 'podcast' ? 85 : 95;

    const lowMid = offline.createBiquadFilter();
    lowMid.type = 'peaking';
    lowMid.frequency.value = 420;
    lowMid.Q.value = 1.4;
    lowMid.gain.value = preset === 'podcast' ? -4.0 : -3.2;

    const presence = offline.createBiquadFilter();
    presence.type = 'peaking';
    presence.frequency.value = 3800;
    presence.Q.value = 1.1;
    presence.gain.value = preset === 'podcast' ? 3.2 : 2.2;

    const comp = offline.createDynamicsCompressor();
    comp.threshold.value = -24;
    comp.knee.value = 10;
    comp.ratio.value = preset === 'podcast' ? 5 : 4;
    comp.attack.value = 0.003;
    comp.release.value = 0.14;

    const limiter = offline.createDynamicsCompressor();
    limiter.threshold.value = -1.0;
    limiter.knee.value = 0;
    limiter.ratio.value = 20;
    limiter.attack.value = 0.001;
    limiter.release.value = 0.05;

    src.connect(highpass);
    highpass.connect(lowMid);
    lowMid.connect(presence);
    presence.connect(comp);
    comp.connect(gainNode);
    gainNode.connect(limiter);
    limiter.connect(offline.destination);
  }

  src.start(0);
  const rendered = await offline.startRendering();

  if (!normalizeLufs) return rendered;

  // Approximate integrated loudness normalization toward -14 LUFS (~0.20 RMS target)
  let sumSq = 0;
  let totalSamples = 0;
  for (let ch = 0; ch < rendered.numberOfChannels; ch++) {
    const data = rendered.getChannelData(ch);
    for (let i = 0; i < data.length; i += 4) {
      sumSq += data[i] * data[i];
      totalSamples++;
    }
  }
  const rms = Math.sqrt(sumSq / Math.max(1, totalSamples));
  if (rms < 1e-5) return rendered;

  const targetRms = 0.1995; // ~ -14 dBFS / LUFS approximation
  const boost = Math.min(3.2, Math.max(0.4, targetRms / rms));

  for (let ch = 0; ch < rendered.numberOfChannels; ch++) {
    const data = rendered.getChannelData(ch);
    for (let i = 0; i < data.length; i++) {
      // Soft-clip protection at -0.5 dB
      const v = data[i] * boost;
      data[i] = Math.max(-0.94, Math.min(0.94, v));
    }
  }
  return rendered;
}
