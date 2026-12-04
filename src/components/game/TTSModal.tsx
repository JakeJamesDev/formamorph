import { KokoroClient, KOKORO_VOICES, type KokoroLoadProgress } from "@/lib/tts/kokoroClient";
import { useState, useEffect, useRef, useCallback, forwardRef, useImperativeHandle } from "react";
import { getGameplayText } from "@/lib/gameplayTextStore";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import IndeterminateProgress from "@/components/ui/indeterminate-progress";
import { ModelDownloadBar } from "@/components/formaquestion/ModelDownloadBar";
import { Progress } from "@/components/ui/progress";
import { Slider } from "@/components/ui/slider";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Hint, Meta } from "@/components/ui/typography";
import { HintInfo } from "@/components/SettingsRows";
import VramReadout from "./VramReadout";
import { useVramStats } from "@/lib/useVramStats";
import { toastError } from "@/lib/linkToast";
import { useMountedRef } from "@/lib/useMountedRef";
import { useSettings } from "@/contexts/SettingsContext";
import { useGameplay } from "@/contexts/GameplayContext";
import { splitForTTS, splitSentenceSegments, stripMarkdownForSpeech } from "@/lib/ttsChunks";
/** Reports generation progress as `done` of `total` sentence-chunks. */
export type TTSProgress = { done: number; total: number };

// Kokoro-82M at fp32 ≈ 331 MB of weights; WebGPU runtime buffers push the live footprint
// higher, so this is a conservative estimate used only for the pre-load low-VRAM warning.
const KOKORO_VRAM_ESTIMATE_MB = 400;

// A single sentence over this many chars is sub-chunked before synthesis (Kokoro caps ~510 tokens);
// matches splitForTTS's default budget. Narration sentences sit well under it.
const TTS_SENTENCE_MAX_CHARS = 400;

export interface TTSModalHandle {
  // Regenerate audio using the already-loaded model/voice. Pass `text` to override the
  // current game text, and `onProgress` to track per-chunk generation. Returns false if no
  // model is loaded yet (caller can open the modal).
  regenerate: (text?: string, onProgress?: (progress: TTSProgress) => void) => Promise<boolean>;
  // Streaming narration: begin a session, feed sentences as the story streams (synthesized in
  // order, one at a time), then end (flush + finalize) or cancel (discard).
  streamStart: () => void;
  streamSentence: (text: string) => void;
  streamEnd: () => void;
  streamCancel: () => void;
}

const TTSModal = forwardRef<TTSModalHandle, {
  isOpen: boolean;
  onOpenChange: (open: boolean) => void;
  onLoadedChange?: (loaded: boolean) => void;
}>(function TTSModal({ isOpen, onOpenChange, onLoadedChange }, ref) {
  const [isLoading, setIsLoading] = useState(false);
  const [loadProgress, setLoadProgress] = useState<KokoroLoadProgress | null>(null);
  const [tts, setTTS] = useState<KokoroClient | null>(null);
  const [voices, setVoices] = useState<string[]>([]);
  const [selectedVoice, setSelectedVoice] = useState("");
  const [isPlaying, setIsPlaying] = useState(false);
  const [webGPUSupported, setWebGPUSupported] = useState(false);
  const {
    vramHelperUrl,
    setVramHelperUrl,
    ttsSpeed,
    setTtsSpeed,
    streamNarrationAudio,
    setStreamNarrationAudio,
    ttsHighlight,
    setTtsHighlight,
  } = useSettings();
  const { ttsPlayback } = useGameplay();
  const mountedRef = useMountedRef();
  const vramStats = useVramStats(vramHelperUrl, { enabled: isOpen });
  const [freeBeforeLoad, setFreeBeforeLoad] = useState<number | null>(null);
  const [isUnloading, setIsUnloading] = useState(false);
  const [genProgress, setGenProgress] = useState<TTSProgress | null>(null);

  // Streaming-narration queue: sentences are synthesized one at a time, in order, as the story
  // streams. Refs (not state) so the caller can push without re-rendering; ttsRef/voiceRef keep the
  // sequential drainer reading the current model/voice without stale closures.
  const streamQueueRef = useRef<string[]>([]);
  const streamDrainingRef = useRef(false);
  const streamEndedRef = useRef(false);
  const streamSentenceIndexRef = useRef(0); // sequential sentence index for the karaoke highlighter
  const streamGenRef = useRef(0); // session token; bumped on start/cancel so a stale drain loop bails
  const drainStreamRef = useRef<() => void>(() => {}); // latest drainStream, for re-kicking after a stale bail
  const ttsRef = useRef(tts);
  const voiceRef = useRef(selectedVoice);
  const speedRef = useRef(ttsSpeed);
  useEffect(() => { ttsRef.current = tts; }, [tts]);
  useEffect(() => { voiceRef.current = selectedVoice; }, [selectedVoice]);
  useEffect(() => { speedRef.current = ttsSpeed; }, [ttsSpeed]);

  // Release the ONNX sessions (frees the WebGPU/VRAM allocation) and return to the load screen.
  const unloadModel = async () => {
    if (!tts) return;
    try {
      setIsUnloading(true);
      await tts.dispose();
    } catch (error) {
      console.error("Failed to unload TTS model:", error);
    } finally {
      setTTS(null);
      setFreeBeforeLoad(null);
      setIsUnloading(false);
    }
  };

  // Min free VRAM across GPUs while the helper is online; null otherwise.
  const minFreeMB =
    vramStats.status === "online"
      ? vramStats.gpus.reduce<number | null>((min, g) => {
          if (g.freeMB == null) return min;
          return min == null ? g.freeMB : Math.min(min, g.freeMB);
        }, null)
      : null;
  const lowVram = minFreeMB != null && minFreeMB < KOKORO_VRAM_ESTIMATE_MB;
  // Once loaded, the drop in free VRAM is Kokoro's actual usage (best-effort).
  const actualUsedMB =
    tts && freeBeforeLoad != null && minFreeMB != null && freeBeforeLoad - minFreeMB > 0
      ? freeBeforeLoad - minFreeMB
      : null;

  // The single point all TTS text passes through on its way to the engine. Strip Markdown here so Kokoro
  // speaks the words, not the syntax (e.g. a stray "*" read aloud as "asterisk").
  const synthesizeSpeech = useCallback(
    (model: KokoroClient, text: string, voice: string, speed: number) =>
      model.generate(stripMarkdownForSpeech(text), { voice, speed }),
    [],
  );

  // Generate audio for `text` with the loaded model/voice; returns false if not ready.
  // One audio unit per sentence so the karaoke highlighter can map the playhead to a sentence; an
  // over-long sentence (past Kokoro's ~510-token cap) is sub-chunked but keeps a single sentenceIndex.
  const generateAudio = useCallback(async (
    text: string,
    onProgress?: (progress: TTSProgress) => void,
  ): Promise<boolean> => {
    if (!tts || !selectedVoice) return false;
    try {
      setIsPlaying(true);
      // Strip before splitting so sentence boundaries + budgets are measured on the spoken words.
      const sentences = splitSentenceSegments(stripMarkdownForSpeech(text))
        .map((s) => s.trim())
        .filter(Boolean);
      const units = sentences.flatMap((sentence, sentenceIndex) =>
        (sentence.length <= TTS_SENTENCE_MAX_CHARS ? [sentence] : splitForTTS(sentence))
          .map((audioText) => ({ audioText, sentenceIndex, sentenceText: sentence })),
      );
      const total = units.length;
      if (total === 0) return false;

      // Start a fresh playback session; each unit plays the moment it's ready (gapless).
      ttsPlayback.reset();
      for (let i = 0; i < total; i++) {
        onProgress?.({ done: i, total });
        const unit = units[i];
        const result = await synthesizeSpeech(tts, unit.audioText, selectedVoice, ttsSpeed);
        ttsPlayback.append(new Float32Array(result.audio), result.sampling_rate, {
          sentenceIndex: unit.sentenceIndex,
          text: unit.sentenceText,
        });
      }
      ttsPlayback.finalize();
      onProgress?.({ done: total, total });
      return true;
    } catch (error) {
      console.error("Failed to generate or play audio:", error);
      return false;
    } finally {
      setIsPlaying(false);
    }
  }, [tts, selectedVoice, ttsSpeed, ttsPlayback, synthesizeSpeech]);

  // Synthesize queued sentences sequentially, appending each to the playback engine; finalize once
  // the stream has ended and the queue is drained.
  const drainStream = useCallback(async () => {
    if (streamDrainingRef.current) return; // one loop at a time
    streamDrainingRef.current = true;
    const gen = streamGenRef.current; // this loop belongs to the session live when it started
    try {
      while (streamGenRef.current === gen && streamQueueRef.current.length > 0) {
        const text = streamQueueRef.current.shift()!;
        const model = ttsRef.current;
        const voice = voiceRef.current;
        if (!model || !voice) continue;
        const sentenceIndex = streamSentenceIndexRef.current++;
        try {
          const result = await synthesizeSpeech(model, text, voice, speedRef.current);
          // A start/cancel during the awaited synthesis reset the playback session — drop this stale audio
          // instead of appending it into the new one.
          if (streamGenRef.current !== gen) break;
          ttsPlayback.append(new Float32Array(result.audio), result.sampling_rate, {
            sentenceIndex,
            text: stripMarkdownForSpeech(text),
          });
        } catch (error) {
          console.error("Failed to synthesize narration sentence:", error);
        }
      }
    } finally {
      streamDrainingRef.current = false;
    }
    if (streamGenRef.current === gen) {
      if (streamEndedRef.current && streamQueueRef.current.length === 0) ttsPlayback.finalize();
    } else if (streamQueueRef.current.length > 0 || streamEndedRef.current) {
      // We bailed on a superseded session but the current one has queued work — kick a fresh loop for it.
      drainStreamRef.current();
    }
  }, [ttsPlayback, synthesizeSpeech]);
  drainStreamRef.current = drainStream;

  const streamStart = useCallback(() => {
    streamGenRef.current++; // new session — any in-flight old loop bails at its next checkpoint
    streamQueueRef.current = [];
    streamEndedRef.current = false;
    streamSentenceIndexRef.current = 0;
    ttsPlayback.reset();
  }, [ttsPlayback]);

  const streamSentence = useCallback((text: string) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    streamQueueRef.current.push(trimmed);
    drainStream();
  }, [drainStream]);

  const streamEnd = useCallback(() => {
    streamEndedRef.current = true;
    drainStream();
  }, [drainStream]);

  const streamCancel = useCallback(() => {
    streamGenRef.current++; // supersede any in-flight drain loop so its pending audio is dropped
    streamQueueRef.current = [];
    streamEndedRef.current = false;
    streamSentenceIndexRef.current = 0;
    ttsPlayback.reset();
  }, [ttsPlayback]);

  useImperativeHandle(ref, () => ({
    regenerate: (text?: string, onProgress?: (progress: TTSProgress) => void) =>
      generateAudio(text ?? (getGameplayText() || "Hello World"), onProgress),
    streamStart,
    streamSentence,
    streamEnd,
    streamCancel,
  }), [generateAudio, streamStart, streamSentence, streamEnd, streamCancel]);

  // Report load/unload so the parent can gate the regenerate button and auto-generation.
  useEffect(() => {
    onLoadedChange?.(!!tts);
  }, [tts, onLoadedChange]);

  useEffect(() => {
    // Check for WebGPU support
    const checkWebGPU = async () => {
      try {
        const gpu = (navigator as Navigator & { gpu?: { requestAdapter(): Promise<unknown> } }).gpu;
        if (!gpu) {
          setWebGPUSupported(false);
          return;
        }
        const adapter = await gpu.requestAdapter();
        setWebGPUSupported(!!adapter);
      } catch (error) {
        console.error("WebGPU check failed:", error);
        setWebGPUSupported(false);
      }
    };
    checkWebGPU();
  }, []);

  useEffect(() => {
    if (tts) {
      const voiceList = [...KOKORO_VOICES];
      setVoices(voiceList);
      setSelectedVoice(voiceList[0]); // Default to first voice
    }
  }, [tts]);

  return (
    <Dialog open={isOpen} onOpenChange={onOpenChange}>
      <DialogContent surface="tts" className="sm:max-w-[640px]">
        <DialogHeader>
          <DialogTitle>Text to Speech</DialogTitle>
          <DialogDescription>
            Model: Kokoro 82M
          </DialogDescription>
        </DialogHeader>
        {isLoading ? (
          // One fixed height for both bars, so the window keeps its size when the download ends.
          <div className="py-4 h-14 flex flex-col justify-center">
            {loadProgress && loadProgress.loaded < loadProgress.total
              ? <ModelDownloadBar progress={loadProgress} />
              : <IndeterminateProgress />}
          </div>
        ) : tts ? (
          <div className="py-4 space-y-4">
            {actualUsedMB != null && (
              <Meta as="p">
                Kokoro is using about {actualUsedMB} MB of VRAM.
              </Meta>
            )}
            <div className="flex flex-col gap-2">
              <label className="text-label font-medium mb-2">Voice Selection</label>
              <Select value={selectedVoice} onValueChange={setSelectedVoice}>
                <SelectTrigger>
                  <SelectValue placeholder="Select a voice" />
                </SelectTrigger>
                <SelectContent>
                  {voices.map((voice) => (
                    <SelectItem key={voice} value={voice}>
                      {voice.replace(/_/g, ' ').replace(/^[ab][fm]_/, '')} ({voice.startsWith('af_') ? 'Female US' :
                        voice.startsWith('am_') ? 'Male US' :
                        voice.startsWith('bf_') ? 'Female UK' : 'Male UK'})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex flex-col gap-2">
              <label className="text-label font-medium flex items-center justify-between">
                <span>Speed</span>
                <span className="text-muted-foreground tabular-nums">{ttsSpeed.toFixed(1)}×</span>
              </label>
              <Hint>Applies to new audio. Select ↻ to speak the current narration again at this speed.</Hint>
              <Slider
                value={[ttsSpeed]}
                min={0.5}
                max={2}
                step={0.1}
                onValueChange={(v) => setTtsSpeed(v[0])}
              />
            </div>
            <div className="flex items-start gap-2">
              <Checkbox
                id="streamNarrationAudio"
                checked={streamNarrationAudio}
                onCheckedChange={(c) => setStreamNarrationAudio(c === true)}
                className="mt-0.5 shrink-0"
              />
              <label htmlFor="streamNarrationAudio" className="text-label leading-4">
                <span className="font-medium">Stream Narration Audio</span>{' '}
                <Hint as="span">Speaks each sentence as soon as it&apos;s written</Hint>
              </label>
              <HintInfo>
                {"Audio starts sooner than when it waits for the whole narration. Text to Speech shares the GPU with your AI when both run on this machine."}
              </HintInfo>
            </div>
            <div className="flex items-start gap-2">
              <Checkbox
                id="ttsHighlight"
                checked={ttsHighlight}
                onCheckedChange={(c) => setTtsHighlight(c === true)}
                className="mt-0.5 shrink-0"
              />
              <label htmlFor="ttsHighlight" className="text-label leading-4">
                <span className="font-medium">Highlight While Speaking</span>{' '}
                <Hint as="span">Highlights the sentence being spoken</Hint>
              </label>
              <HintInfo>
                {"The highlight moves when you drag the playback bar. Some browsers can't show it."}
              </HintInfo>
            </div>
            <Button
            className='w-full'
              onClick={async () => {
                setGenProgress({ done: 0, total: 1 });
                const ok = await generateAudio(getGameplayText() || "Hello World", setGenProgress);
                setGenProgress(null);
                if (ok) onOpenChange(false);
              }}
              disabled={isPlaying || isUnloading}
            >
              {isPlaying ? "Generating…" : "Start"}
            </Button>
            {isPlaying && genProgress && (
              <div className="space-y-1">
                <Progress value={(genProgress.done / genProgress.total) * 100} className="h-2" />
                <Meta as="p" className="text-center">
                  Generating sentence {Math.min(genProgress.done + 1, genProgress.total)} of {genProgress.total}…
                </Meta>
              </div>
            )}
            <Button
              variant="outline"
              className="w-full"
              onClick={unloadModel}
              disabled={isPlaying || isUnloading}
            >
              {isUnloading ? "Unloading…" : "Unload Model"}
            </Button>
          </div>
        ) : null}
        {!tts && (
          <DialogFooter>
            <div className="space-y-4 w-full">
              <VramReadout stats={vramStats} compact />
              {/* Dev-only: point the readout at the `npm run vram-helper` server. The desktop app reads VRAM
                  natively and the web build has no source, so this only matters in dev. */}
              {import.meta.env.DEV && (
                <div className="flex items-center gap-2">
                  <label htmlFor="vramHelperUrl" className="text-meta text-muted-foreground whitespace-nowrap">VRAM helper URL</label>
                  <Input
                    id="vramHelperUrl"
                    value={vramHelperUrl}
                    onChange={(e) => setVramHelperUrl(e.target.value)}
                    className="h-8 text-meta"
                  />
                </div>
              )}
              {!webGPUSupported && (
                <div className="text-label text-destructive">
                  This browser doesn&apos;t support WebGPU, so Text to Speech can&apos;t run. Open Formamorph in a browser with WebGPU, such as Chrome or Edge.
                </div>
              )}
              {lowVram && (
                <div className="text-label text-destructive whitespace-nowrap">
                  Low VRAM: about {KOKORO_VRAM_ESTIMATE_MB} MB needed, {minFreeMB} MB free. Loading may fail.
                </div>
              )}
              <Button
                onClick={async () => {
                  try {
                    setFreeBeforeLoad(minFreeMB);
                    setIsLoading(true);
                    setLoadProgress(null);
                    const model = await KokoroClient.load({
                      dtype: "fp32",
                      device: "webgpu",
                      onProgress: (progress) => { if (mountedRef.current) setLoadProgress(progress); },
                    });
                    if (!mountedRef.current) return;
                    setTTS(model);
                    setIsLoading(false);
                  } catch (error) {
                    console.error("Failed to load TTS model:", error);
                    toastError(error, { headline: "Couldn't load the Text to Speech model. Try again." });
                    if (mountedRef.current) setIsLoading(false);
                  }
                }}
                disabled={isLoading || !webGPUSupported}
              >
                Load Model
              </Button>
            </div>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
});

export default TTSModal;
