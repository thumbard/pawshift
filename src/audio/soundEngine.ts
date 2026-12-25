import type { ActorId } from '../types/level';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private musicEnabled = true;
  private musicTimer: number | null = null;
  private noteStep = 0;

  // Cozy sunlit C-major pentatonic melody notes (Hz)
  private readonly melody = [523.25, 659.25, 783.99, 659.25, 880.0, 783.99, 659.25, 587.33];

  setSettings(muted: boolean, musicEnabled: boolean): void {
    this.muted = muted;
    this.musicEnabled = musicEnabled;
    if (this.muted || !this.musicEnabled) {
      this.stopMusic();
    } else if (this.ctx) {
      this.startMusic();
    }
  }

  unlock(): void {
    if (typeof window === 'undefined') return;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    if (!this.muted && this.musicEnabled) {
      this.startMusic();
    }
  }

  private playTone(
    freq: number,
    duration: number,
    type: OscillatorType = 'sine',
    volume = 0.14,
    slideToFreq?: number,
    delay = 0
  ): void {
    if (this.muted || !this.ctx) return;
    const now = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideToFreq) {
      osc.frequency.exponentialRampToValueAtTime(slideToFreq, now + duration);
    }
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(volume, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  playActorSwitch(actorId: ActorId): void {
    this.unlock();
    if (actorId === 'pip') {
      // Cute high kitten chirp-meow
      this.playTone(760, 0.14, 'triangle', 0.14, 980);
      this.playTone(980, 0.12, 'sine', 0.1, 720, 0.11);
    } else if (actorId === 'bruno') {
      // Warm deep Maine Coon mrow
      this.playTone(260, 0.22, 'triangle', 0.18, 340);
      this.playTone(340, 0.16, 'sine', 0.12, 230, 0.16);
    } else if (actorId === 'zephyr') {
      // Airy musical sky-cat trill
      this.playTone(620, 0.12, 'sine', 0.12, 920);
      this.playTone(920, 0.18, 'sine', 0.11, 1180, 0.09);
    } else {
      // Milo crisp chime
      this.playTone(480, 0.12, 'triangle', 0.13, 640);
    }
  }

  playJump(): void {
    this.unlock();
    this.playTone(320, 0.14, 'sine', 0.12, 580);
  }

  playVent(): void {
    this.unlock();
    this.playTone(420, 0.18, 'triangle', 0.14, 880);
    this.playTone(880, 0.14, 'sine', 0.1, 620, 0.15);
  }

  playTreat(): void {
    this.unlock();
    this.playTone(784, 0.12, 'sine', 0.16);
    this.playTone(1046.5, 0.16, 'sine', 0.16, undefined, 0.08);
    this.playTone(1318.5, 0.25, 'triangle', 0.14, undefined, 0.16);
  }

  playSignal(active: boolean): void {
    this.unlock();
    if (active) {
      this.playTone(440, 0.14, 'triangle', 0.14);
      this.playTone(554.37, 0.16, 'triangle', 0.14, undefined, 0.08);
      this.playTone(659.25, 0.28, 'sine', 0.14, undefined, 0.16);
    } else {
      this.playTone(440, 0.14, 'sine', 0.08, 330);
    }
  }

  playCallParty(): void {
    this.unlock();
    this.playTone(880, 0.12, 'sine', 0.14);
    this.playTone(1174.66, 0.18, 'sine', 0.14, undefined, 0.09);
  }

  playBubbleRescue(): void {
    this.unlock();
    this.playTone(360, 0.25, 'sine', 0.14, 680);
  }

  playFanfare(): void {
    this.unlock();
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      this.playTone(n, 0.3, 'triangle', 0.16, undefined, idx * 0.11);
    });
  }

  private startMusic(): void {
    if (this.musicTimer !== null || typeof window === 'undefined') return;
    this.musicTimer = window.setInterval(() => {
      if (this.muted || !this.musicEnabled || !this.ctx || this.ctx.state !== 'running') return;
      const freq = this.melody[this.noteStep % this.melody.length];
      this.noteStep++;
      // Soft marimba-like gentle pulse
      this.playTone(freq * 0.5, 0.55, 'sine', 0.032);
      if (this.noteStep % 2 === 0) {
        this.playTone(freq, 0.32, 'triangle', 0.022);
      }
    }, 950);
  }

  private stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const soundEngine = new SoundEngine();
