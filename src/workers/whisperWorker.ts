import { pipeline, env } from '@xenova/transformers';

env.allowLocalModels = false;
env.useBrowserCache = true;

let transcriber: any = null;

self.onmessage = async (e: MessageEvent) => {
  const { type, audioData } = e.data;

  if (type === 'TRANSCRIBE') {
    try {
      self.postMessage({ status: 'loading', message: 'Loading Whisper model (first time only)...' });

      if (!transcriber) {
        transcriber = await pipeline('automatic-speech-recognition', 'Xenova/whisper-tiny.en', {
          quantized: true,
        });
      }

      self.postMessage({ status: 'processing', message: 'Generating synchronized word captions...' });

      const result = await transcriber(audioData, {
        return_timestamps: 'word',
        chunk_length_s: 30,
        stride_length_s: 5,
      });

      const captions = (result.chunks || []).map((chunk: any, i: number) => ({
        id: `cap_${i}_${Date.now()}`,
        text: chunk.text.trim(),
        start: chunk.timestamp[0],
        end: chunk.timestamp[1] ?? chunk.timestamp[0] + 0.5,
      }));

      self.postMessage({ status: 'done', data: captions });
    } catch (err: any) {
      self.postMessage({ status: 'error', message: err.message });
    }
  }
};
