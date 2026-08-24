// Offscreen document for audio playback in Manifest V3
// This runs in a DOM context where AudioContext is available

/** Must match OFFSCREEN_TARGET in the service worker's offscreen-audio-manager. */
const OFFSCREEN_TARGET = 'offscreen-audio';

interface AudioMessage {
  target?: string;
  action: string;
  data?: any;
}

interface TimerAudioState {
  /** Which sound is currently ticking, so repeat requests can be ignored. */
  soundName: string | null;
  tickBuffer: AudioBuffer | null;
  tockBuffer: AudioBuffer | null;
  interval: NodeJS.Timeout | null;
  isTickTurn: boolean;
}

interface NoiseState {
  context: AudioContext | null;
  source: AudioBufferSourceNode | null;
  gainNode: GainNode | null;
  isPlaying: boolean;
}

class OffscreenAudioManager {
  private timerAudio: TimerAudioState = {
    soundName: null,
    tickBuffer: null,
    tockBuffer: null,
    interval: null,
    isTickTurn: true
  };

  private noiseState: NoiseState = {
    context: null,
    source: null,
    gainNode: null,
    isPlaying: false
  };

  /**
   * One AudioContext for the lifetime of the document.
   *
   * Each context consumes a hardware audio slot and Chrome caps a document at
   * roughly six. Creating one per decode -- as this previously did, without
   * ever closing them -- exhausted the pool after a few ticking cycles and all
   * audio failed until the document was recreated.
   */
  private sharedContext: AudioContext | null = null;

  /** Decoded buffers keyed by filename; decoding is slow and results are reusable. */
  private bufferCache = new Map<string, AudioBuffer>();

  constructor() {
    chrome.runtime.onMessage.addListener((message: AudioMessage, sender, sendResponse) => {
      if (message?.target !== OFFSCREEN_TARGET) {
        return; // Not for us -- let other contexts handle it.
      }

      this.handleMessage(message).then(sendResponse).catch(error => {
        console.error('[Offscreen] Error handling audio message:', error);
        sendResponse(undefined);
      });
      return true; // Keep the message channel open for async response
    });
  }

  private getContext(): AudioContext {
    if (!this.sharedContext || this.sharedContext.state === 'closed') {
      this.sharedContext = new AudioContext();
    }
    return this.sharedContext;
  }

  /**
   * The context, guaranteed to be actually running.
   *
   * An `AudioContext` built without user activation starts `suspended`, and an
   * offscreen document is created programmatically by the service worker, so it
   * never has a user gesture to inherit. A suspended context accepts
   * `source.start()` without complaint and plays nothing.
   *
   * Both the noise and notification paths resumed by hand; the ticking path did
   * not, which is why timer sounds were silent while notification sounds
   * worked. Resuming here rather than at each call site means a future playback
   * path cannot reintroduce the same gap.
   */
  private async getRunningContext(): Promise<AudioContext> {
    const context = this.getContext();
    if (context.state === 'suspended') {
      await context.resume();
    }
    return context;
  }

  private async handleMessage(message: AudioMessage): Promise<any> {
    switch (message.action) {
      case 'startTimerSound':
        return this.startTimerSound(message.data.soundName);
      case 'stopTimerSound':
        return this.stopTimerSound();
      case 'startNoise':
        return this.startNoise(message.data.type, message.data.volume);
      case 'stopNoise':
        return this.stopNoise();
      case 'playNotificationSound':
        return this.playNotificationSound(message.data.soundName);
      default:
        console.warn('Unknown audio action:', message.action);
    }
  }

  private async loadAudioBuffer(filename: string): Promise<AudioBuffer> {
    const cached = this.bufferCache.get(filename);
    if (cached) return cached;

    const url = chrome.runtime.getURL(`audio/${filename}.mp3`);
    const response = await fetch(url);
    const arrayBuffer = await response.arrayBuffer();

    const buffer = await this.getContext().decodeAudioData(arrayBuffer);
    this.bufferCache.set(filename, buffer);
    return buffer;
  }

  private async startTimerSound(soundName: string): Promise<void> {
    // Already ticking this exact sound. The service worker re-asserts the sound
    // on every wake-up, and restarting would stack a second interval on top of
    // the first (audible as double-ticking).
    if (this.timerAudio.soundName === soundName && this.timerAudio.interval) {
      return;
    }
    if (this.noiseState.isPlaying && this.timerAudio.soundName === soundName) {
      return;
    }

    // Stop any existing timer sound
    await this.stopTimerSound();
    this.timerAudio.soundName = soundName;

    // Check if it's a noise sound
    const noiseType = this.getNoiseTypeFromSoundName(soundName);
    if (noiseType) {
      return this.startNoise(noiseType, 0.1);
    }

    // Handle tick-tock sounds
    const soundMap: Record<string, { tick: string; tock: string }> = {
      'stopwatch': { tick: 'stopwatch-tick', tock: 'stopwatch-tock' },
      'wristwatch': { tick: 'wristwatch-tick', tock: 'wristwatch-tock' },
      'clock': { tick: 'clock-tick', tock: 'clock-tock' },
      'wall-clock': { tick: 'wall-clock-tick', tock: 'wall-clock-tock' },
      'desk-clock': { tick: 'desk-clock-tick', tock: 'desk-clock-tock' },
      'wind-up-clock': { tick: 'wind-up-clock-tick', tock: 'wind-up-clock-tock' },
      'metronome': { tick: 'metronome-tick', tock: 'metronome-tock' },
      'wood-block': { tick: 'wood-block', tock: 'wood-block' },
      'pulse': { tick: 'pulse', tock: 'pulse' },
      'tick1': { tick: 'tick1', tock: 'tick2' }
    };

    const soundFiles = soundMap[soundName];
    if (!soundFiles) {
      console.warn(`Timer sound not found: ${soundName}`);
      this.timerAudio.soundName = null;
      return;
    }

    // Load audio buffers
    this.timerAudio.tickBuffer = await this.loadAudioBuffer(soundFiles.tick);
    this.timerAudio.tockBuffer = await this.loadAudioBuffer(soundFiles.tock);

    // Resume before the first tick. Without this the context stays suspended
    // and every subsequent `source.start()` is silently dropped.
    await this.getRunningContext();

    // Start tick-tock interval
    this.timerAudio.interval = setInterval(() => {
      this.playNextTickTock();
    }, 1000);

    // Play first tick immediately
    this.playNextTickTock();
  }

  private playNextTickTock(): void {
    const buffer = this.timerAudio.isTickTurn
      ? this.timerAudio.tickBuffer
      : this.timerAudio.tockBuffer;

    if (buffer) {
      const context = this.getContext();
      const source = context.createBufferSource();
      source.buffer = buffer;
      source.connect(context.destination);
      source.start();
    }

    this.timerAudio.isTickTurn = !this.timerAudio.isTickTurn;
  }

  private async stopTimerSound(): Promise<void> {
    // Stop tick-tock interval
    if (this.timerAudio.interval) {
      clearInterval(this.timerAudio.interval);
      this.timerAudio.interval = null;
    }

    // Buffers stay in the cache; only the playback state is reset. The shared
    // AudioContext is deliberately left open for reuse.
    this.timerAudio.tickBuffer = null;
    this.timerAudio.tockBuffer = null;
    this.timerAudio.isTickTurn = true;
    this.timerAudio.soundName = null;

    // Also stop any noise
    await this.stopNoise();
  }

  private generateNoiseBuffer(type: 'white' | 'pink' | 'brown', context: AudioContext, duration: number = 2): AudioBuffer {
    const sampleRate = context.sampleRate;
    const buffer = context.createBuffer(1, sampleRate * duration, sampleRate);
    const data = buffer.getChannelData(0);
    
    switch (type) {
      case 'white':
        for (let i = 0; i < data.length; i++) {
          data[i] = Math.random() * 2 - 1;
        }
        break;
        
      case 'pink':
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < data.length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          data[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.11;
          b6 = white * 0.115926;
        }
        break;
        
      case 'brown':
        let lastOut = 0;
        for (let i = 0; i < data.length; i++) {
          const white = Math.random() * 2 - 1;
          data[i] = (lastOut + (0.02 * white)) / 1.02;
          lastOut = data[i];
          data[i] *= 3.5;
        }
        break;
    }
    
    return buffer;
  }

  private async startNoise(type: 'white' | 'pink' | 'brown', volume: number): Promise<void> {
    await this.stopNoise();

    this.noiseState.context = await this.getRunningContext();

    // Generate noise buffer
    const noiseBuffer = this.generateNoiseBuffer(type, this.noiseState.context, 2);
    
    // Create source and gain nodes
    this.noiseState.source = this.noiseState.context.createBufferSource();
    this.noiseState.gainNode = this.noiseState.context.createGain();
    
    // Configure nodes
    this.noiseState.source.buffer = noiseBuffer;
    this.noiseState.source.loop = true;
    this.noiseState.gainNode.gain.setValueAtTime(volume, this.noiseState.context.currentTime);
    
    // Connect and start
    this.noiseState.source.connect(this.noiseState.gainNode);
    this.noiseState.gainNode.connect(this.noiseState.context.destination);
    this.noiseState.source.start(0);
    
    this.noiseState.isPlaying = true;
  }

  private async stopNoise(): Promise<void> {
    if (this.noiseState.source) {
      try {
        this.noiseState.source.stop();
        this.noiseState.source.disconnect();
      } catch (error) {
        // Ignore errors when stopping already stopped sources
      }
      this.noiseState.source = null;
    }
    
    if (this.noiseState.gainNode) {
      this.noiseState.gainNode.disconnect();
      this.noiseState.gainNode = null;
    }

    // The context is shared and intentionally not closed here.
    this.noiseState.context = null;
    this.noiseState.isPlaying = false;
  }

  private async playNotificationSound(soundName: string): Promise<void> {
    const soundMap: Record<string, string> = {
      'gong-1': 'gong',
      'gong-2': 'gong-2',
      'bell': 'bell',
      'chime': 'chime',
      'computer-magic': 'computer-magic',
      'robot-blip': 'robot-blip',
      'tone': 'tone',
      'digital-watch': 'digital-watch',
      'analog-alarm-clock': 'analog-alarm-clock',
      'digital-alarm-clock': 'digital-alarm-clock',
      'fire-pager': 'fire-pager',
      'glass-ping': 'glass-ping',
      'music-box': 'music-box',
      'pin-drop': 'pin-drop',
      'robot-blip-1': 'robot-blip-1',
      'train-horn': 'train-horn',
      'bike-horn': 'bike-horn',
      'ding': 'ding'
    };

    const actualSoundName = soundMap[soundName] || soundName;
    const buffer = await this.loadAudioBuffer(actualSoundName);

    const context = await this.getRunningContext();

    const source = context.createBufferSource();
    source.buffer = buffer;
    source.connect(context.destination);
    source.start();

    // The shared context stays open; disconnect the node once it has finished.
    source.onended = () => source.disconnect();
  }

  private getNoiseTypeFromSoundName(soundName: string): 'white' | 'pink' | 'brown' | null {
    switch (soundName) {
      case 'white-noise':
        return 'white';
      case 'pink-noise':
        return 'pink';
      case 'brown-noise':
        return 'brown';
      default:
        return null;
    }
  }
}

// Initialize the audio manager
new OffscreenAudioManager();