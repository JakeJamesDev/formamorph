import { useCallback, useEffect, useRef, useState } from 'react';
import { embeddingModelState, useEmbeddingModelState, type EmbeddingLoadProgress } from '@/lib/embeddingModelState';
import { isEmbeddingModelCached } from '@/lib/embeddingModelFiles';
import { disposeEmbeddingModel, isEmbeddingModelReady, leaveEmbeddingModelLoad, loadEmbeddingModel } from '@/lib/embeddingWorkerClient';
import { useMountedRef } from '@/lib/useMountedRef';
import type { HelpSettings, HelpSettingsChange } from '@/lib/formaquestion/helpSettings';

/** The embedding model is loaded or cached on the device. */
const modelOnDevice = async () => isEmbeddingModelReady() || isEmbeddingModelCached();

/** A try has work to do: the model is missing, or the last try failed, which files on the device can also do. */
const tryNeeded = async () => embeddingModelState().error !== null || !(await modelOnDevice());

/** The Semantic Search switch, and the model download it starts or joins. */
export interface SemanticSearch {
  /** The switch is on: the source is on, or a try that the player started here still runs. */
  readonly on: boolean;
  readonly downloading: boolean;
  readonly progress: EmbeddingLoadProgress | null;
  /** The message of the last failed download, while this switch is on or its own download failed. */
  readonly error: string | null;
  /** Any flip of the switch is the player's answer, so it no longer goes on by itself. */
  setOn: (on: boolean) => void;
}

/** A switch that is off and idle, for tests. */
export const IDLE_SEMANTIC_SEARCH: SemanticSearch = {
  on: false, downloading: false, progress: null, error: null,
  setOn: () => {},
};

/**
 * Held above the settings dialog, so closing it keeps a download. The source goes on only when the model is
 * on the device, and a failure never changes it: a failed first download leaves the switch off, and a failed
 * download of a switch that was on leaves it on. `inDialog` is a help dialog that stands in for the window.
 */
export function useSemanticSearch(settings: HelpSettings, change: (next: HelpSettingsChange) => void, open = true, inDialog = false): SemanticSearch {
  const mounted = useMountedRef();
  const model = useEmbeddingModelState();
  const latest = useRef(0);
  /** The try the player started here: a switch that goes on, or Retry. */
  const [attempt, setAttempt] = useState<'none' | 'running' | 'failed'>('none');

  const setOn = useCallback((on: boolean) => {
    const mine = ++latest.current;
    const current = () => mounted.current && latest.current === mine;
    if (!on) {
      setAttempt('none');
      // A loaded model goes when nobody else holds it. A download goes on.
      if (isEmbeddingModelReady()) void disposeEmbeddingModel('help');
      else leaveEmbeddingModelLoad('help');
      change({ semanticOffer: 'decided', sources: { semantic: false } });
      return;
    }
    change({ semanticOffer: 'decided' });
    setAttempt('running');
    void (async () => {
      try {
        const needed = await tryNeeded();
        if (!current()) return; // off again by now, so this try takes no hold
        if (needed) await loadEmbeddingModel('help');
        if (!current()) return;
        change({ sources: { semantic: true } });
        setAttempt('none');
      } catch {
        if (!current()) return;
        // Cancel and Delete in the Downloads list end a load with no error, so there is nothing to retry.
        setAttempt(embeddingModelState().error !== null ? 'failed' : 'none');
      }
    })();
  }, [change, mounted]);

  const undecided = settings.semanticOffer === 'undecided';
  const sourceOn = settings.sources.semantic;
  // A source that is on with its model missing downloads it: one try for each open of the window. The window
  // that comes back after a help dialog is still the same open.
  const opened = open || inDialog;
  const sourceOnRef = useRef(sourceOn);
  sourceOnRef.current = sourceOn;
  useEffect(() => {
    if (!opened || !sourceOnRef.current) return;
    let live = true;
    void (async () => {
      if (!(await tryNeeded()) || !live || !sourceOnRef.current) return;
      loadEmbeddingModel('help').catch(() => {}); // the row shows it with Retry
    })();
    return () => { live = false; };
  }, [opened]);

  const starting = attempt === 'running';
  const downloading = model.downloading && (starting || sourceOn);
  const error = starting || sourceOn || attempt === 'failed' ? model.error : null;

  // A model on the device turns the source on, unless the player answered. Each open checks again.
  useEffect(() => {
    if (!open || !undecided || sourceOn || starting) return;
    let live = true;
    void (async () => {
      let onDevice = false;
      try {
        onDevice = await modelOnDevice();
      } catch {
        // An unreadable cache reads as no model.
      }
      if (!live || !mounted.current || !onDevice) return;
      change({ semanticOffer: 'decided', sources: { semantic: true } });
    })();
    return () => { live = false; };
  }, [open, undecided, sourceOn, starting, change, mounted]);

  return { on: sourceOn || starting, downloading, progress: downloading ? model.progress : null, error, setOn };
}
