import { Cutter, downsample, type CutterEvents } from './cutter.js';
import workletUrl from './worklet.js?url&no-inline';

export type NoEars = 'not-allowed' | 'in-use' | 'not-here';

export interface EarEvents extends CutterEvents {
  /** Somebody calls, or the browser takes the microphone away. */
  onLost?(): void;
}

/** The microphone. Sound stays in the memory of this page until a piece is sent. */
export class Ears {
  private stream: MediaStream | undefined;
  private context: AudioContext | undefined;
  private readonly cutter: Cutter;
  private listening = false;
  private ended = false;

  constructor(private readonly events: EarEvents) {
    this.cutter = new Cutter(events);
  }

  /** Has to be called from a click, or a phone gives no sound. */
  async open(): Promise<NoEars | undefined> {
    if (!navigator.mediaDevices?.getUserMedia || typeof AudioWorkletNode === 'undefined') return 'not-here';
    const context = new AudioContext();
    this.context = context;
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch (error) {
      this.close();
      const name = error instanceof DOMException ? error.name : '';
      return name === 'NotAllowedError' ? 'not-allowed' : name === 'NotReadableError' || name === 'AbortError' ? 'in-use' : 'not-here';
    }
    // Somebody went on without the microphone while the browser was still asking.
    if (this.ended) {
      this.close();
      return undefined;
    }
    await context.audioWorklet.addModule(workletUrl);
    await context.resume();
    const ear = new AudioWorkletNode(context, 'ear', { numberOfInputs: 1, numberOfOutputs: 0, channelCount: 1 });
    ear.port.onmessage = ({ data }: MessageEvent<Float32Array>) => {
      if (this.listening) this.cutter.feed(downsample(data, context.sampleRate));
    };
    context.createMediaStreamSource(this.stream).connect(ear);
    for (const track of this.stream.getTracks()) track.onended = () => this.events.onLost?.();
    this.listening = true;
    return undefined;
  }

  get isSpeaking(): boolean {
    return this.cutter.isSpeaking;
  }

  /** While the page asks its question, it must not hear itself. */
  pause(): void {
    this.listening = false;
    this.cutter.reset();
  }

  resume(): void {
    this.listening = true;
  }

  flush(): void {
    this.cutter.flush();
  }

  close(): void {
    this.ended = true;
    this.listening = false;
    for (const track of this.stream?.getTracks() ?? []) track.stop();
    this.stream = undefined;
    void this.context?.close().catch(() => undefined);
    this.context = undefined;
  }
}
