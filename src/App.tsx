import React, { useState, useRef, useEffect } from 'react';
import { BackgroundRemovalEngine } from './utils/bgRemoval';
import { detectSilence, AudioCutSegment } from './utils/silenceTrimmer';

export default function App() {
  const [videoSrc, setVideoSrc] = useState<string | null>(null);
  const [captions, setCaptions] = useState<any[]>([]);
  const [activeSegments, setActiveSegments] = useState<AudioCutSegment[]>([]);
  const [status, setStatus] = useState<string>('Ready');
  const [bgMode, setBgMode] = useState<'off' | 'transparent' | 'greenscreen'>('off');

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const bgEngineRef = useRef<BackgroundRemovalEngine | null>(null);
  const workerRef = useRef<Worker | null>(null);

  useEffect(() => {
    workerRef.current = new Worker(new URL('./workers/whisperWorker.ts', import.meta.url), {
      type: 'module',
    });

    workerRef.current.onmessage = (e) => {
      const { status: workerStatus, message, data } = e.data;
      if (workerStatus === 'done') {
        setCaptions(data);
        setStatus(`Generated ${data.length} captions!`);
      } else {
        setStatus(message);
      }
    };

    if (canvasRef.current) {
      const ctx = canvasRef.current.getContext('2d');
      bgEngineRef.current = new BackgroundRemovalEngine((results) => {
        if (ctx && canvasRef.current) {
          bgEngineRef.current?.renderToCanvas(ctx, results, canvasRef.current.width, canvasRef.current.height);
        }
      });
    }

    return () => workerRef.current?.terminate();
  }, []);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setVideoSrc(URL.createObjectURL(file));
      setCaptions([]);
      setActiveSegments([]);
    }
  };

  const handleAutoSubtitles = async () => {
    if (!videoSrc) return;
    setStatus('Extracting audio track for transcription...');
    
    const audioCtx = new AudioContext({ sampleRate: 16000 });
    const response = await fetch(videoSrc);
    const arrayBuffer = await response.arrayBuffer();
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);
    const channelData = audioBuffer.getChannelData(0);

    workerRef.current?.postMessage({
      type: 'TRANSCRIBE',
      audioData: channelData,
    });
  };

  const handleSilenceTrimmer = async () => {
    if (!videoSrc) return;
    setStatus('Analyzing audio levels for silence...');
    
    const audioCtx = new AudioContext();
    const response = await fetch(videoSrc);
    const arrayBuffer = await response.arrayBuffer();
    const audioBuffer = await audioCtx.decodeAudioData(arrayBuffer);

    const segments = await detectSilence(audioBuffer, -35, 0.3);
    setActiveSegments(segments);
    setStatus(`Trimmed silence! Kept ${segments.length} active speech sections.`);
  };

  return (
    <div className="flex flex-col h-screen bg-neutral-900 text-white p-4 font-sans select-none">
      <header className="flex justify-between items-center mb-3">
        <h1 className="text-xl font-bold bg-gradient-to-r from-blue-400 to-indigo-500 bg-clip-text text-transparent">
          AI Video Editor
        </h1>
        <span className="text-xs bg-neutral-800 px-2 py-1 rounded text-neutral-400">{status}</span>
      </header>

      {/* Video Preview Area */}
      <div className="relative flex-1 bg-black rounded-xl overflow-hidden flex items-center justify-center border border-neutral-800">
        {videoSrc ? (
          <>
            <video
              ref={videoRef}
              src={videoSrc}
              controls
              playsInline
              className={`max-h-full max-w-full ${bgMode !== 'off' ? 'hidden' : 'block'}`}
            />
            <canvas
              ref={canvasRef}
              className={`max-h-full max-w-full ${bgMode === 'off' ? 'hidden' : 'block'}`}
              width={1280}
              height={720}
            />
          </>
        ) : (
          <label className="cursor-pointer bg-blue-600 hover:bg-blue-700 px-4 py-2 rounded-lg font-medium shadow">
            Select Video
            <input type="file" accept="video/*" onChange={handleFileUpload} className="hidden" />
          </label>
        )}
      </div>

      {/* AI Controls */}
      <div className="grid grid-cols-3 gap-2 my-3">
        <button
          onClick={handleAutoSubtitles}
          disabled={!videoSrc}
          className="bg-neutral-800 disabled:opacity-50 hover:bg-neutral-700 p-2 rounded-lg text-xs font-semibold"
        >
          ✨ Auto Captions
        </button>

        <button
          onClick={() => {
            const nextMode = bgMode === 'off' ? 'greenscreen' : bgMode === 'greenscreen' ? 'transparent' : 'off';
            setBgMode(nextMode);
            if (bgEngineRef.current) bgEngineRef.current.mode = nextMode;
          }}
          disabled={!videoSrc}
          className="bg-neutral-800 disabled:opacity-50 hover:bg-neutral-700 p-2 rounded-lg text-xs font-semibold"
        >
          🪄 BG: {bgMode.toUpperCase()}
        </button>

        <button
          onClick={handleSilenceTrimmer}
          disabled={!videoSrc}
          className="bg-neutral-800 disabled:opacity-50 hover:bg-neutral-700 p-2 rounded-lg text-xs font-semibold"
        >
          ✂️ Cut Silence
        </button>
      </div>

      {/* Multi-Track Timeline */}
      <div className="h-28 bg-neutral-950 rounded-lg p-2 border border-neutral-800 overflow-x-auto flex flex-col justify-between">
        <div className="text-[11px] text-neutral-400 flex justify-between">
          <span>Timeline</span>
          <span>{captions.length} Subtitles | {activeSegments.length} Cuts</span>
        </div>
        <div className="h-12 bg-neutral-900 rounded border border-neutral-800 flex items-center gap-1 px-1 overflow-x-auto">
          {activeSegments.length > 0
            ? activeSegments.map((s, idx) => (
                <div
                  key={idx}
                  className="bg-indigo-600/80 border border-indigo-400 h-8 rounded px-1.5 flex items-center text-[10px] whitespace-nowrap"
                >
                  Clip {idx + 1} ({s.start.toFixed(1)}s - {s.end.toFixed(1)}s)
                </div>
              ))
            : captions.map((c) => (
                <div
                  key={c.id}
                  className="bg-amber-600/80 border border-amber-400 h-8 rounded px-1.5 flex items-center text-[10px] whitespace-nowrap"
                >
                  "{c.text}"
                </div>
              ))}
        </div>
      </div>
    </div>
  );
}
