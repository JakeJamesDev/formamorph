// Storage is real (in-memory): SettingsProvider and the modal both read it on mount.
import 'fake-indexeddb/auto';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { useEffect, useRef } from 'react';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import { SettingsProvider, useSettings } from '@/contexts/SettingsContext';
import { ThemeProvider } from '@/components/theme-provider';
import { SettingsModal } from './SettingsModal';
import { SURFACE_LABELS } from '@/lib/promptGroups';
import { CONTEXT_LABELS } from '@/lib/requestAnatomy';
import { LANDING_PULSE_CLASS } from '@/lib/landingPulse';
import { ringOn } from '@/test/landing';
import { DEFAULT_TEXT_ENDPOINT_VALUES, textEndpointPresetCodec } from '@/lib/textEndpointPresets';

const anatomy = vi.hoisted(() => ({ build: vi.fn() }));

/**
 * Settings → Prompts navigation: what selecting a prompt lands on, what the rail lists under it, and how
 * you get back. The hub is the state with no editor open, so what these assert is which of the two is on
 * screen — the map, or a field.
 */

// The bundled-engine panel talks to Electron IPC, and the embedding model is a worker download. Neither
// runs in jsdom, and neither is what these tests are about.
vi.mock('@/components/modals/LocalModelPanel', () => ({ LocalModelPanel: () => null }));
vi.mock('@/lib/embeddingWorkerClient', () => ({
  loadEmbeddingModel: () => Promise.resolve(),
  disposeEmbeddingModel: () => {},
}));
vi.mock('@/lib/anatomyPreview', async () => {
  const actual = await vi.importActual<typeof import('@/lib/anatomyPreview')>('@/lib/anatomyPreview');
  return {
    ...actual,
    buildAnatomyHub: (...args: Parameters<typeof actual.buildAnatomyHub>) => {
      anatomy.build(...args);
      return actual.buildAnatomyHub(...args);
    },
  };
});

const openPrompts = (props: { initialPromptTab?: string; initialPromptSurface?: string } = {}) =>
  render(
    <ThemeProvider>
      <SettingsProvider>
        <SettingsModal isOpen onOpenChange={() => {}} forcedMode="advanced" initialTab="prompts" {...props} />
      </SettingsProvider>
    </ThemeProvider>,
  );

const openEndpoints = () =>
  render(
    <ThemeProvider>
      <SettingsProvider>
        <SettingsModal isOpen onOpenChange={() => {}} forcedMode="advanced" initialTab="endpoints" />
      </SettingsProvider>
    </ThemeProvider>,
  );

/** The rail's own row for a prompt or an editor — a button, unlike the anatomy's region headings. */
const railRow = (name: string) => screen.getAllByRole('button', { name }).at(-1)!;

/** The hub draws the whole request, so its two region hints are what says it is on screen. */
const onHub = () => screen.queryByText("Sent first, as one block that sets the AI's rules") !== null;

/** The open surface is the sub-row marked current; the hub marks none, since it is not an editor. */
const onSystemEditor = () => railRow(SURFACE_LABELS.system).getAttribute('aria-current') === 'true';

/** The prompt's one-line description, the same text on every surface. */
const describesPrompt = () => screen.queryByText(/Writes the story itself/) !== null;

function EnableTemperatureOverride() {
  const { setEndpointSamplerEnabled } = useSettings();
  const enabled = useRef(false);
  useEffect(() => {
    if (!enabled.current) {
      enabled.current = true;
      setEndpointSamplerEnabled('temperature', true);
    }
  }, [setEndpointSamplerEnabled]);
  return null;
}

function CreateEndpointWithNoLimit() {
  const { activeTextEndpointPresetIsBuiltIn, addTextEndpointPreset, setMaxOutputOverrideEnabled } = useSettings();
  const created = useRef(false);
  const disabled = useRef(false);
  useEffect(() => {
    if (!created.current && activeTextEndpointPresetIsBuiltIn) {
      created.current = true;
      addTextEndpointPreset('Custom Endpoint');
    } else if (created.current && !activeTextEndpointPresetIsBuiltIn && !disabled.current) {
      disabled.current = true;
      setMaxOutputOverrideEnabled(false);
    }
  }, [activeTextEndpointPresetIsBuiltIn, addTextEndpointPreset, setMaxOutputOverrideEnabled]);
  return null;
}

const temperatureReadout = () => document.getElementById('customTemp')!.closest('.space-y-2')!;
const endpointTemperatureReadout = () => document.getElementById('endpointTemperature')!.closest('.space-y-2')!;

function seedNoLimitNarrationEndpoint() {
  localStorage.setItem('FORMAMORPH_textEndpointPresets', textEndpointPresetCodec.serialize({
    activeId: 'no-limit',
    presets: [{
      id: 'no-limit', name: 'No Limit', values: {
        ...DEFAULT_TEXT_ENDPOINT_VALUES,
        maxOutputOverride: { enabled: false, value: DEFAULT_TEXT_ENDPOINT_VALUES.maxOutputOverride.value },
      },
    }],
  }));
  localStorage.setItem('FORMAMORPH_paragraphLimit', 'auto');
}

beforeEach(() => {
  localStorage.clear();
  anatomy.build.mockClear();
});

describe('Settings → Prompts landing', () => {
  it('opens on the hub rather than on a wall of template text', () => {
    openPrompts();
    expect(onHub()).toBe(true);
    expect(onSystemEditor()).toBe(false);
  });

  it('lands on the hub when another prompt is selected', () => {
    openPrompts();
    fireEvent.click(railRow('Choices'));
    expect(onHub()).toBe(true);
  });

  it('lists the editors under the open prompt, and no Anatomy among them', () => {
    openPrompts();
    for (const label of Object.values(SURFACE_LABELS)) {
      expect(screen.getAllByRole('button', { name: label }).length).toBeGreaterThan(0);
    }
    expect(screen.queryAllByRole('button', { name: 'Anatomy' })).toHaveLength(0);
  });

  it('opens an editor from its sub-row, and returns to the hub when the prompt is re-selected', () => {
    openPrompts();
    fireEvent.click(railRow(SURFACE_LABELS.system));
    expect(onSystemEditor()).toBe(true);
    expect(onHub()).toBe(false);

    fireEvent.click(railRow('Narration'));
    expect(onHub()).toBe(true);
    expect(onSystemEditor()).toBe(false);
  });

  it('heads the hub, the editors and the options with what the prompt does', () => {
    openPrompts();
    expect(onHub()).toBe(true);
    expect(describesPrompt()).toBe(true);

    fireEvent.click(railRow(SURFACE_LABELS.system));
    expect(describesPrompt()).toBe(true);

    fireEvent.click(railRow(SURFACE_LABELS.options));
    expect(onSystemEditor()).toBe(false);
    expect(describesPrompt()).toBe(true);
  });
});

describe('Settings → Prompts endpoint sampler fallback', () => {
  it('calls an omitted sampler Endpoint Default when its routed endpoint has no override', () => {
    openPrompts({ initialPromptSurface: 'options' });

    expect(temperatureReadout()).toHaveTextContent('Endpoint Default');
  });

  it('calls an omitted sampler Endpoint Override when its routed endpoint supplies it', async () => {
    render(
      <ThemeProvider>
        <SettingsProvider>
          <EnableTemperatureOverride />
          <SettingsModal isOpen onOpenChange={() => {}} forcedMode="advanced" initialTab="prompts" initialPromptSurface="options" />
        </SettingsProvider>
      </ThemeProvider>,
    );

    await waitFor(() => expect(temperatureReadout()).toHaveTextContent('Endpoint Override'));
  });
});

describe('Settings → Prompts output limit', () => {
  it('passes no narration cap to the Request Anatomy when the resolved endpoint sends no Max Output limit', async () => {
    seedNoLimitNarrationEndpoint();

    openPrompts({ initialPromptTab: 'narration' });

    await waitFor(() => expect(anatomy.build).toHaveBeenCalledWith(
      'narration', expect.anything(), expect.anything(), expect.anything(), expect.objectContaining({ maxTokens: undefined }),
    ));
    expect(document.body.textContent).not.toMatch(/Write at most \d+ short paragraphs\./);
  });
});

describe('Settings → Endpoints sampler fallback', () => {
  it('uses Endpoint Default capitalization while its sampler override is off', () => {
    openEndpoints();

    expect(endpointTemperatureReadout()).toHaveTextContent('Endpoint Default');
  });
});

describe('Settings → Endpoints Max Output', () => {
  it('locks the shared endpoint cap', () => {
    openEndpoints();

    expect(screen.getByRole('checkbox', { name: 'Override Endpoint Limit' })).toBeDisabled();
    expect(document.getElementById('maxTokens')).toBeDisabled();
  });

  it('calls an omitted user endpoint cap No Limit', async () => {
    render(
      <ThemeProvider>
        <SettingsProvider>
          <CreateEndpointWithNoLimit />
          <SettingsModal isOpen onOpenChange={() => {}} forcedMode="advanced" initialTab="endpoints" />
        </SettingsProvider>
      </ThemeProvider>,
    );

    await waitFor(() => expect(screen.getByText('No Limit')).toBeInTheDocument());
  });
});

describe('Settings → Prompts dev-router landing', () => {
  it('lands on the hub for the anatomy surface', () => {
    openPrompts({ initialPromptTab: 'narration', initialPromptSurface: 'anatomy' });
    expect(onHub()).toBe(true);
  });

  it('lands on the hub for a surface that no longer exists', () => {
    openPrompts({ initialPromptTab: 'narration', initialPromptSurface: 'nonsense' });
    expect(onHub()).toBe(true);
  });

  it('still lands on a named editor', () => {
    openPrompts({ initialPromptTab: 'narration', initialPromptSurface: 'system' });
    expect(onSystemEditor()).toBe(true);
    expect(onHub()).toBe(false);
  });
});

describe('Settings → Prompts fullscreen', () => {
  it('hands the docked panel back at the exit click, under the still-fading window', async () => {
    // Every element gets area: the morph refuses to grow out of a zero-size rect (jsdom lays nothing
    // out), and the geometry should look like the real thing either way.
    const rect = { left: 10, top: 10, width: 300, height: 200, right: 310, bottom: 210, x: 10, y: 10, toJSON: () => ({}) } as DOMRect;
    const spy = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(rect);
    try {
      openPrompts();
      fireEvent.click(screen.getAllByRole('button', { name: 'View full screen' })[0]);
      const fullWindow = screen.getByRole('dialog', { name: 'Prompts' });
      // One way out, the window's corner button; the fields inside drop their own toggle.
      expect(screen.getAllByRole('button', { name: 'Exit full screen' })).toHaveLength(1);

      fireEvent.click(within(fullWindow).getByRole('button', { name: 'Exit full screen' }));
      // Closing is the window fading out in place over the restored view, so the instant the exit is
      // pressed the docked panel — its toggle back to "View full screen" — must already be rendered,
      // while the window itself is still mounted for its fade. `hidden: true` because the dialog
      // primitive aria-hides everything outside the still-open window; the panel paints regardless.
      expect(screen.getByRole('dialog', { name: 'Prompts' })).toBeTruthy();
      expect(screen.getAllByRole('button', { name: 'View full screen', hidden: true }).length).toBeGreaterThan(0);
      // The fading window still holds its corner button; nothing outside it says Exit.
      expect(screen.getAllByRole('button', { name: 'Exit full screen', hidden: true }).every((b) => fullWindow.contains(b))).toBe(true);

      await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Prompts' })).toBeNull());
    } finally {
      spy.mockRestore();
    }
  });
});

describe('Settings → Prompts jumps', () => {
  /** A highlighted run in the drawn request — a button named for the editor it opens. */
  const anatomyRun = (editor: string) =>
    screen.getAllByRole('button').find((b) => b.getAttribute('aria-label') === `Open the ${editor}`)!;

  it('opens the editor a highlighted run belongs to', () => {
    openPrompts();
    // The hub draws the narration request; its system-prompt run is the way into that editor.
    fireEvent.click(anatomyRun(SURFACE_LABELS.system));
    expect(onSystemEditor()).toBe(true);
    expect(onHub()).toBe(false);
  });

  it('lands a stacked narration line on the Messages view, at the field it names', () => {
    openPrompts();
    // Memory Summaries ships on, so the recap exchange is in the drawn request.
    fireEvent.click(anatomyRun('Recap Message'));
    expect(onHub()).toBe(false);
    expect(onSystemEditor()).toBe(false);
    // The Messages view stacks the live conditional lines, each under its own name.
    expect(screen.getByText('Recap Message')).toBeInTheDocument();
    expect(screen.getByText('Now Message')).toBeInTheDocument();
  });

  it('stacks the Since Last Turn Message with thinking off, and leaves it out with thinking on', () => {
    localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
    const { unmount } = openPrompts();
    fireEvent.click(anatomyRun('Since Last Turn Message'));
    expect(screen.getByText('Since Last Turn Message')).toBeInTheDocument();
    expect(screen.getByText('Sent when Since Last Turn lists anything for the AI')).toBeInTheDocument();
    unmount();
    localStorage.setItem('FORMAMORPH_thinkingMode', 'inline');
    openPrompts();
    expect(screen.queryAllByRole('button').filter((b) => b.getAttribute('aria-label') === 'Open the Since Last Turn Message')).toEqual([]);
    fireEvent.click(anatomyRun('Recap Message'));
    expect(screen.queryByText('Since Last Turn Message')).toBeNull();
  });

  it('stacks the Recall Message with Scene Recall alone on, and leaves it out with Memory Summaries off', () => {
    localStorage.setItem('FORMAMORPH_sceneRecall', 'true');
    const { unmount } = openPrompts();
    fireEvent.click(anatomyRun('Recall Message'));
    expect(screen.getByText('Frames a recalled scene as the past')).toBeInTheDocument();
    unmount();
    localStorage.setItem('FORMAMORPH_memoryDigests', 'false');
    localStorage.setItem('FORMAMORPH_thinkingMode', 'off');
    openPrompts();
    expect(screen.queryAllByRole('button').filter((b) => b.getAttribute('aria-label') === 'Open the Recall Message')).toEqual([]);
    fireEvent.click(anatomyRun('Since Last Turn Message'));
    expect(screen.queryByText('Frames a recalled scene as the past')).toBeNull();
  });

  it('scrolls the Messages view to the field the jump names, and pulses it', async () => {
    const scrolled: Element[] = [];
    const realScroll = Element.prototype.scrollIntoView;
    Element.prototype.scrollIntoView = function scrollIntoView(this: Element) { scrolled.push(this); };
    try {
      openPrompts();
      fireEvent.click(anatomyRun('Now Message'));
      await waitFor(() => expect(scrolled.map((el) => el.textContent)).toContainEqual(expect.stringContaining('Now Message')));
      expect(scrolled.map((el) => el.textContent)).not.toContainEqual(expect.stringContaining('Recap Message'));
      expect(ringOn(scrolled.at(-1) as HTMLElement, LANDING_PULSE_CLASS)).toBe(true);
    } finally {
      Element.prototype.scrollIntoView = realScroll;
    }
  });
});

describe('Settings → Prompts anatomy view mode', () => {
  /** The hub's view bar. Radix Tabs select on mousedown, which a plain click never sends. */
  const modeTab = (label: 'Chips' | 'Preview') => screen.getByRole('tab', { name: label });
  const showMode = (label: 'Chips' | 'Preview') => fireEvent.mouseDown(modeTab(label));

  it('keeps the chosen view while another prompt is selected', () => {
    openPrompts();
    showMode('Preview');
    fireEvent.click(railRow('Choices'));
    expect(onHub()).toBe(true);
    expect(modeTab('Preview')).toHaveAttribute('data-state', 'active');
  });

  it('keeps it across a trip into an editor and back to the hub', () => {
    openPrompts();
    showMode('Preview');
    fireEvent.click(railRow(SURFACE_LABELS.system));
    expect(onSystemEditor()).toBe(true);
    fireEvent.click(railRow('Narration'));
    expect(modeTab('Preview')).toHaveAttribute('data-state', 'active');
  });
});

describe('Settings → Prompts chip jumps', () => {
  /** A chip in the drawn request. A chip is named by its own word, here as in the editor, and the
   *  editor it belongs to rides its tip — so the chip to click is named, not the destination. */
  const chip = (label: string) => screen.getByRole('button', { name: label });

  it('opens the editor holding a clicked chip, and reveals that chip there', async () => {
    // jsdom has no layout, so the scroll the reveal asks for is the observable half of it; the ring is
    // the other, and lands on the chip's own node.
    const scrollTo = vi.fn();
    Element.prototype.scrollIntoView = scrollTo;
    openPrompts();
    // The World chip is placed in the narration System Prompt.
    fireEvent.click(chip('World'));
    expect(onSystemEditor()).toBe(true);
    expect(onHub()).toBe(false);
    // The reveal retries on a timer until the editor's chips have mounted.
    await waitFor(() => expect(document.querySelector('[data-chip-token].editor-find-target')).not.toBeNull());
    expect(scrollTo).toHaveBeenCalled();
  });

  it('follows an assembled block to the anatomy of the prompt that wrote it', () => {
    openPrompts();
    // Memory Summaries ships on, so the narration request carries the condensed recap band.
    fireEvent.click(chip(CONTEXT_LABELS.condensed));
    // The destination is that prompt's own hub, not one of its editors.
    expect(onHub()).toBe(true);
    // Which prompt's hub it is: opening its System editor names the job the Summaries prompt does.
    fireEvent.click(railRow(SURFACE_LABELS.system));
    expect(screen.getByText(/Condenses an older turn/)).toBeInTheDocument();
  });
});
