/** Runs beside the page and hands over the sound in steps of about 40 ms. */
class Ear extends AudioWorkletProcessor {
  constructor() {
    super();
    this.parts = new Float32Array(1920);
    this.at = 0;
  }

  process(inputs) {
    const sound = inputs[0]?.[0];
    if (sound) {
      for (const sample of sound) {
        this.parts[this.at++] = sample;
        if (this.at === this.parts.length) {
          this.port.postMessage(this.parts.slice());
          this.at = 0;
        }
      }
    }
    return true;
  }
}

registerProcessor('ear', Ear);
