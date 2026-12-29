import type { MediaFileEntry } from '../types';

/**
 * Web Audio API Mall Radio Engine
 * Makes user-supplied MP3 tracks genuinely sound like they are echoing through
 * recessed ceiling speakers in a spacious 2008 American shopping mall atrium.
 */
export class MallRadioEngine {
  private ctx: AudioContext | null = null;
  private audioEl: HTMLAudioElement;
  private sourceNode: MediaElementAudioSourceNode | null = null;
  private dryGain: GainNode | null = null;
  private wetGain: GainNode | null = null;
  private masterGain: GainNode | null = null;
  private tracks: MediaFileEntry[] = [];
  private currentIndex = 0;
  private volume = 0.5;
  private reverbMix = 0.58;
  private isPlaying = false;
  private onTrackChange?: (name: string, index: number, total: number, playing: boolean) => void;

  constructor(onTrackChange?: (name: string, index: number, total: number, playing: boolean) => void) {
    this.onTrackChange = onTrackChange;
    this.audioEl = new Audio();
    this.audioEl.crossOrigin = 'anonymous';
    this.audioEl.addEventListener('ended', () => this.next());
  }

  private ensureGraph() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioCtx();

    this.sourceNode = this.ctx.createMediaElementSource(this.audioEl);

    // Ceiling speaker EQ: roll off sub-bass & crisp top-end, boost warm mid presence
    const highPass = this.ctx.createBiquadFilter();
    highPass.type = 'highpass';
    highPass.frequency.value = 145;
    highPass.Q.value = 0.7;

    const midPeak = this.ctx.createBiquadFilter();
    midPeak.type = 'peaking';
    midPeak.frequency.value = 1850;
    midPeak.gain.value = 3.5;
    midPeak.Q.value = 0.9;

    const lowPass = this.ctx.createBiquadFilter();
    lowPass.type = 'lowpass';
    lowPass.frequency.value = 5400;
    lowPass.Q.value = 0.65;

    // Gentle compression like a PA system limiter
    const comp = this.ctx.createDynamicsCompressor();
    comp.threshold.value = -20;
    comp.ratio.value = 4;

    // Large terrazzo mall atrium impulse response
    const convolver = this.ctx.createConvolver();
    convolver.buffer = this.createMallImpulse(2.6, 2.2);

    this.dryGain = this.ctx.createGain();
    this.wetGain = this.ctx.createGain();
    this.masterGain = this.ctx.createGain();

    this.updateGains();

    this.sourceNode.connect(highPass);
    highPass.connect(midPeak);
    midPeak.connect(lowPass);
    lowPass.connect(comp);

    comp.connect(this.dryGain);
    comp.connect(convolver);
    convolver.connect(this.wetGain);

    this.dryGain.connect(this.masterGain);
    this.wetGain.connect(this.masterGain);
    this.masterGain.connect(this.ctx.destination);
  }

  private createMallImpulse(duration: number, decay: number): AudioBuffer {
    const rate = this.ctx!.sampleRate;
    const length = Math.floor(rate * duration);
    const impulse = this.ctx!.createBuffer(2, length, rate);
    for (let ch = 0; ch < 2; ch++) {
      const data = impulse.getChannelData(ch);
      for (let i = 0; i < length; i++) {
        // Subtle early reflections + smooth diffuse atrium tail
        const t = i / length;
        const env = Math.pow(1 - t, decay);
        data[i] = (Math.random() * 2 - 1) * env * 0.45;
      }
      // Subtle early slapback echoes off glass atrium skylight
      const d1 = Math.floor(rate * 0.085);
      const d2 = Math.floor(rate * 0.175);
      if (d1 < length) data[d1] += 0.35;
      if (d2 < length) data[d2] += 0.22;
    }
    return impulse;
  }

  private updateGains() {
    if (!this.dryGain || !this.wetGain || !this.masterGain) return;
    this.dryGain.gain.value = 1 - this.reverbMix * 0.45;
    this.wetGain.gain.value = this.reverbMix * 0.72;
    this.masterGain.gain.value = this.volume;
  }

  public setTracks(tracks: MediaFileEntry[]) {
    this.tracks = tracks;
    this.currentIndex = 0;
    if (tracks.length > 0) {
      this.loadTrack(0, false);
    } else {
      this.audioEl.pause();
      this.isPlaying = false;
      this.emit();
    }
  }

  private loadTrack(index: number, autoPlay: boolean) {
    if (this.tracks.length === 0) return;
    this.currentIndex = ((index % this.tracks.length) + this.tracks.length) % this.tracks.length;
    this.audioEl.src = this.tracks[this.currentIndex].url;
    if (autoPlay) {
      this.play();
    } else {
      this.emit();
    }
  }

  public async play() {
    if (this.tracks.length === 0) return;
    this.ensureGraph();
    if (this.ctx!.state === 'suspended') {
      await this.ctx!.resume();
    }
    if (!this.audioEl.src) {
      this.audioEl.src = this.tracks[this.currentIndex].url;
    }
    try {
      await this.audioEl.play();
      this.isPlaying = true;
    } catch {
      this.isPlaying = false;
    }
    this.emit();
  }

  public pause() {
    this.audioEl.pause();
    this.isPlaying = false;
    this.emit();
  }

  public toggle() {
    if (this.isPlaying) this.pause();
    else this.play();
  }

  public next() {
    if (this.tracks.length === 0) return;
    this.loadTrack(this.currentIndex + 1, true);
  }

  public prev() {
    if (this.tracks.length === 0) return;
    this.loadTrack(this.currentIndex - 1, true);
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    this.updateGains();
  }

  public setReverbMix(mix: number) {
    this.reverbMix = Math.max(0, Math.min(1, mix));
    this.updateGains();
  }

  private emit() {
    const track = this.tracks[this.currentIndex];
    this.onTrackChange?.(track ? track.name.replace(/\.mp3$/i, '') : 'No MP3s loaded', this.currentIndex, this.tracks.length, this.isPlaying);
  }

  public dispose() {
    this.audioEl.pause();
    this.audioEl.src = '';
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
  }
}
