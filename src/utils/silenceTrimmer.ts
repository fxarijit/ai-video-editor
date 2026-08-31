export interface AudioCutSegment {
  start: number;
  end: number;
}

export async function detectSilence(
  audioBuffer: AudioBuffer,
  thresholdDb = -35,
  minSilenceDuration = 0.35,
  padding = 0.08
): Promise<AudioCutSegment[]> {
  const channelData = audioBuffer.getChannelData(0);
  const sampleRate = audioBuffer.sampleRate;
  const windowSize = Math.floor(sampleRate * 0.05);
  const thresholdAmp = Math.pow(10, thresholdDb / 20);

  const isSilent: boolean[] = [];

  for (let i = 0; i < channelData.length; i += windowSize) {
    let sum = 0;
    const end = Math.min(i + windowSize, channelData.length);
    for (let j = i; j < end; j++) {
      sum += channelData[j] * channelData[j];
    }
    const rms = Math.sqrt(sum / (end - i));
    isSilent.push(rms < thresholdAmp);
  }

  const activeSegments: AudioCutSegment[] = [];
  let inSpeech = false;
  let speechStart = 0;
  const windowSec = windowSize / sampleRate;

  for (let i = 0; i < isSilent.length; i++) {
    const time = i * windowSec;
    if (!isSilent[i] && !inSpeech) {
      inSpeech = true;
      speechStart = Math.max(0, time - padding);
    } else if (isSilent[i] && inSpeech) {
      let silentCount = 0;
      while (i + silentCount < isSilent.length && isSilent[i + silentCount]) {
        silentCount++;
      }
      if (silentCount * windowSec >= minSilenceDuration) {
        inSpeech = false;
        activeSegments.push({
          start: speechStart,
          end: Math.min(audioBuffer.duration, time + padding),
        });
        i += silentCount - 1;
      }
    }
  }

  if (inSpeech) {
    activeSegments.push({ start: speechStart, end: audioBuffer.duration });
  }

  return activeSegments;
}
