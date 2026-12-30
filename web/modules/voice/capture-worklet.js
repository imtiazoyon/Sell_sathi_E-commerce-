"use strict";
// Box-filter the actual device sample rate to 16 kHz mono. 40-ms packets keep
// mobile data usage lower, and a fresh buffer per transfer avoids copies.
class SalesSathiVoiceCapture extends AudioWorkletProcessor {
    frame;
    offset;
    ratio;
    weight;
    sum;
    constructor() {
        super();
        this.frame = new Float32Array(640);
        this.offset = 0;
        this.ratio = sampleRate / 16000;
        this.weight = 0;
        this.sum = 0;
    }
    emit(sample) {
        this.frame[this.offset++] = sample;
        if (this.offset === 640) {
            const frame = this.frame;
            this.frame = new Float32Array(640);
            this.offset = 0;
            this.port.postMessage(frame, [frame.buffer]);
        }
    }
    process(inputs, _outputs) {
        const input = inputs[0]?.[0];
        if (!input)
            return true;
        for (const x of input) {
            let remaining = 1;
            while (remaining > 1e-8) {
                const take = Math.min(remaining, this.ratio - this.weight);
                this.weight += take;
                this.sum += x * take;
                remaining -= take;
                if (this.weight >= this.ratio - 1e-8) {
                    this.emit(this.sum / this.ratio);
                    this.weight = 0;
                    this.sum = 0;
                }
            }
        }
        // The worklet never plays back the microphone.
        return true;
    }
}
registerProcessor('salessathi-voice-capture', SalesSathiVoiceCapture);
