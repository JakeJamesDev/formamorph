/**
 * Every user-facing string the Settings modal shows for a setting: the row label, the one-line
 * description beside its control, the optional `ⓘ` body, and the confirmation dialogs its buttons open.
 *
 * It exists so the modal reads as though it were written in one sitting. The rules the copy follows are
 * asserted in `settingsCopy.test.ts` against this table rather than trusted to review, so a new setting
 * cannot arrive without a description, with a period on one sentence, or with a sentence-case label.
 *
 * Out of scope: the setup guides (`LlmSetupGuide`, `ImageSetupGuide`), which are multi-paragraph
 * tutorials rather than settings, and dynamic status lines, which report what just happened rather than
 * describing a control.
 */

/** One setting row's copy. */
export type SettingCopy = {
  label: string;
  /** The line beside the control. Verb-first or second person, ≤ 12 words, no period on one sentence. */
  description: string;
  /** Markdown shown behind the `ⓘ`. Carries cost, tradeoff, or mechanism — never a restatement. */
  info?: string;
  /** Narration-message fields only: when this message is sent, in terms of app features and the turn —
   *  the timing is runtime-conditional, so it can't be inferred from the field being visible. */
  sentWhen?: string;
  /** Renders the badge. The word itself never appears in `description`. */
  experimental?: true;
};

/** A confirmation dialog's copy. The body is a real sentence, so only the title is length-ruled. */
export type ConfirmCopy = { title: string; description: string };

/** One option inside a segmented row. `help` follows the same rules as a row `description`. */
export type SettingOptionCopy<V extends string = string> = {
  value: V;
  label: string;
  /** The line shown beneath the control while this option is picked. Same rules as a `description`. */
  help: string;
  /** Markdown appended to the row's `ⓘ` while this option is picked, so the cost or mechanism that
   *  doesn't fit `help` is a click away. Authored only where the option has more to say. */
  detail?: string;
  /** Renders the marker on the item itself. The word never appears in `help`. */
  recommended?: true;
};

/** The ⓘ of both font rows: the reading need each accessibility typeface serves, since the options show bare names. */
const FONT_PURPOSES = `Four typefaces serve reading needs:

- **OpenDyslexic** for dyslexia
- **Atkinson Hyperlegible** for low vision
- **Lexend** for reading fluency
- **Andika** for early literacy`;

export const SETTINGS_COPY = {
  // ── Display · Appearance ────────────────────────────────────────────────────
  theme: {
    label: 'Theme',
    description: 'Sets the light or dark color scheme',
  },
  themeColor: {
    label: 'Theme Color',
    description: 'Sets the color palette for both themes',
  },
  font: {
    label: 'Font',
    description: 'Sets the typeface for the whole app',
    info: FONT_PURPOSES,
  },

  // ── Display · Scene ─────────────────────────────────────────────────────────
  backgroundMusic: {
    label: 'Background Music',
    description: 'Plays each location’s music during the scene',
  },
  locationBackground: {
    label: 'Location Background',
    description: 'Shows the location image behind the game',
  },
  backgroundFade: {
    label: 'Background Fade',
    description: 'Fades the location image toward the background for readability',
  },

  // ── Display · Weather ───────────────────────────────────────────────────────
  weatherBackground: {
    label: 'Weather Background',
    description: 'Shows the weather behind the game, in worlds that have weather',
    info: 'If your device is set to reduce motion, the weather moves slowly and a storm shows no lightning.',
  },
  weatherForeground: {
    label: 'Weather Foreground',
    description: 'Plays a short effect over the game when the weather changes',
    info: 'Nothing plays when you load a save or start a new game, or when your device is set to reduce motion.',
  },

  // ── Display · Narration ─────────────────────────────────────────────────────
  narrationLayout: {
    label: 'Narration Layout',
    description: 'Shows one turn per page, or the whole story as a chat',
    info: `**Pages** shows one turn at a time. Use the page buttons to read back.

**Chat** shows every turn in one list that you scroll. Your actions show on the right.`,
  },
  narrationReveal: {
    label: 'Narration Reveal',
    description: 'Sets how each sentence appears as it streams',
  },
  aiLanguage: {
    label: 'AI Language',
    description: 'Sets the language or style the AI writes in',
    info: `Applies to the narration, the choices and the answers in Formaquestion.

Pick a suggestion or type your own. A **style** works too, like *formal English* or *pirate speak*.`,
  },
  characterMentions: {
    label: 'Character Mentions',
    description: 'Links each name and pronoun in the narration to its entity',
    experimental: true,
    info: `Tells who “she”, “he” or “the courier” is in each passage once it finishes.

- Runs a model **on your device**
- One-time download when you turn it on
- English stories only
- Turning it off deletes the download`,
  },
  characterMentionsModel: {
    label: 'Mentions Model',
    description: 'Chooses the model that reads the narration',
  },
  contributeCorrections: {
    label: 'Share Corrections',
    description: 'Shares corrected passages; accepted ones are kept',
    info: `Your corrections help the model link names and quotes to the right speaker for everyone.

- Each time you make a pick in **Wrong character?**, sends the **whole passage** and your corrections for it
- Staff review each passage. Accepted passages are kept for training, even after you delete your account.
- Needs a signed-in account and your 18+ confirmation
- Turning it off stops future sends`,
  },
  paragraphLimit: {
    label: 'Paragraph Limit',
    description: 'Caps how many paragraphs the model writes each turn',
  },
  markdownFormatting: {
    label: 'Markdown Formatting',
    description: 'Allows bold, lists, and tables in narration',
  },
  stripLinksAndImages: {
    label: 'Strip Links And Images',
    description: 'Sends past narration to the AI without markdown links and images',
    info: `Keeps each link’s text and removes each image before past narration goes to the AI.

- Covers past narration, memory summaries, diary entries and recall results
- The story you read still shows them
- Your world’s own text stays as written

Turn it off if your model should keep writing links.`,
  },

  // ── Display · Accessibility ─────────────────────────────────────────────────
  narrationFont: {
    label: 'Narration Font',
    description: 'Sets a separate typeface for the story text',
    info: FONT_PURPOSES,
  },
  narrationTextSize: {
    label: 'Narration Text Size',
    description: 'Scales the story text without affecting the app',
  },
  lineSpacing: {
    label: 'Line Spacing',
    description: 'Sets the gap between lines of story text',
  },
  quoteColor: {
    label: 'Quote Color',
    description: 'Colors quoted speech so dialogue stands out',
    info: `Applies to the narration and your own typed lines. The color comes from your theme unless you set your own below.

Only double quotes count. Apostrophes and single quotes stay plain, so contractions keep the text color.`,
  },
  quoteColorLight: {
    label: 'Light Mode Color',
    description: 'Replaces the theme’s quote color in light mode',
    info: 'Dark mode keeps its own color. **Reset to Theme** brings back the theme’s color for light mode.',
  },
  quoteColorDark: {
    label: 'Dark Mode Color',
    description: 'Replaces the theme’s quote color in dark mode',
    info: 'Light mode keeps its own color. **Reset to Theme** brings back the theme’s color for dark mode.',
  },
  quoteItalic: {
    label: 'Quote Italic',
    description: 'Sets quoted speech in italic',
    info: 'Applies to the narration, your own typed lines and the choice buttons, with or without the **Quote Color** checkbox',
  },

  // ── Display · Inspection ────────────────────────────────────────────────────
  showReasoning: {
    label: 'Show Reasoning',
    description: 'Shows the model’s private reasoning above each turn',
    info: `Some models reason in private before they write, and the **Thinking** setting can add that step. Shows that text as a collapsible note above the narration.

The text is saved either way. Turn this on later and past turns show theirs too.`,
  },
  showSilentRequests: {
    label: 'Show Silent Requests',
    description: 'Shows background requests in the status bar and context viewer',
    info: `Covers background requests such as **Memory Summaries**, **Character Diaries** and **Describe New Characters**.

Helps when you build a world or debug a prompt.`,
  },

  // ── Output · Turn Extras ────────────────────────────────────────────────────
  systemPrompts: {
    label: 'System Prompts',
    description: 'Chooses which follow-up requests run after each turn',
    info: 'Each item runs as its own request after the narration. Turn one off and its feature stops: the choice buttons, stat changes or location changes. Its editor on the **Prompts** tab hides too.',
  },
  moveAutomatically: {
    label: 'Move Automatically',
    description: 'Resolves the move before the scene is written',
    info: 'Applies your action\'s move first, so the scene is narrated in the new location. Skips the **Move to…?** confirmation.',
  },
  entityMovement: {
    label: 'Entity Movement',
    description: 'Asks the AI each turn whether entities here come with you',
    info: `- Adds **one request** a turn, for every entity that can come with you
- Without it, followers still follow and fixed entities keep their places`,
  },

  // ── Output · Reasoning ──────────────────────────────────────────────────────
  thinking: {
    label: 'Thinking',
    description: 'Sets how the AI plans a turn before writing it',
  },
  limitActiveCharacters: {
    label: 'Limit Active Characters',
    description: 'Caps how many characters plan their motivation each turn',
    info: `- Each character that plans adds its **own request**
- Without a cap, the **Director** picks as many as the scene needs`,
  },
  nativeReasoning: {
    label: 'Native Reasoning',
    description: 'Sets whether reasoning models think, and how hard',
    // The reasoning-model caveat for every effort level, said once for the whole control.
    info: `Some models reason in private before they answer. Uncheck to stop that on every prompt. Each prompt keeps its own setting for when you check it again.

- The dropdown sets how much effort they spend
- **Model Default** sends no hint
- Every prompt set to **Global** uses this strength
- Models without native reasoning ignore it`,
  },

  // ── Output · Tools ──────────────────────────────────────────────────────────
  tools: {
    label: 'Tools',
    description: 'Lets the AI call Tools to get information it lacks',
    experimental: true,
    info: `Sends each prompt the Tools it's offered in the **Tools** tab. Uncheck to send no Tools to any prompt.

- Only endpoints that support Tools receive them
- Each round of calls adds a request, so turns take longer`,
  },

  // ── Output · Memory ─────────────────────────────────────────────────────────
  memorySummaries: {
    label: 'Memory Summaries',
    description: 'Condenses older turns so long stories stay coherent',
    info: `Recent turns stay word for word; older ones shrink to a summary the AI still reads.

Runs one extra request per turn. Edit its prompt under **Prompts → Summaries**.`,
  },
  semanticMemory: {
    label: 'Semantic Memory',
    description: 'Keeps the memories most relevant to your action',
    info: `When memories no longer all fit, keeps the ones most **relevant to your current action** instead of dropping the oldest.

- Runs a small model **on your device**
- One-time **~23 MB** download when you turn it on
- Nothing about your story leaves your device`,
  },
  memoryCap: {
    label: 'Memory Cap',
    description: 'Caps how many memories the AI receives each turn',
    info: `Only the most relevant memories stay, even when more would fit.

- Smaller, sharper prompts on long stories
- The story opening and the newest memories always stay
- Off keeps everything that fits`,
  },
  sceneRecall: {
    label: 'Scene Recall',
    description: 'Recalls a full past scene when your action returns to it',
    info: `Return to someone you made a promise to, and the AI rereads that scene word for word. The scene is marked as the past.

- At most **two scenes** per turn
- Never near-duplicates of each other or of recent turns
- Uses the **Semantic Memory** model and memories`,
  },
  timeInMemory: {
    label: 'Time in Memory',
    description: 'Records when each memory happened',
    experimental: true,
    info: `Stamps each memory like *"Day 3, evening — two days ago"* and states the present moment in the recap.

- Without it, the AI receives an undated list and guesses how long ago things were
- Time of day stays coarse (*morning*, *evening*), never a clock reading
- Uses the game clock shown in the **Log** panel`,
  },
  measuredClock: {
    label: 'Measured Clock',
    description: 'Measures how much story time each turn takes',
    experimental: true,
    info: `Lets the turn's events set how much story time passes. Without it, each action costs the **Time Per Turn** below.

- A few spoken words cost minutes; a night's rest costs hours; *"three weeks later"* costs three weeks
- Adds one small request per turn, next to choices and stat updates
- Feeds the **Log** panel's clock, stat regeneration, and **Time in Memory**`,
  },
  timePerTurn: {
    label: 'Time Per Turn',
    description: 'Sets how much story time each turn adds',
    info: `Moves the clock this far each turn. The default is 1 hour.

- Enter an amount, then pick minutes, hours, days or weeks
- Enter 0 to hold the clock still, so short scenes don't run days ahead
- Feeds the **Log** panel's clock, stat regeneration, and **Time in Memory**`,
  },
  semanticLore: {
    label: 'Semantic Lore',
    description: 'Activates dictionary entries by meaning as well as by keyword',
    info: `Write *"the ruined tower"* and an *Old Beacon* entry can activate with none of its keywords present.

- Keyword activation is unchanged; this only **adds** entries
- Uses the same on-device model as **Semantic Memory** (~23 MB when you first turn it on)`,
  },

  // ── Output · Characters ─────────────────────────────────────────────────────
  describeNewCharacters: {
    label: 'Describe New Characters',
    description: 'Writes a description for each character the story invents',
    info: `Adds a written description to each character the story invents, so you can open it like any authored entity. They already appear in the **Entities** panel on their own.

Runs one extra request the first time a new character is named. Remove any you don't want from the **Entities** panel during the game.`,
  },
  characterDiaries: {
    label: 'Character Diaries',
    description: 'Gives each character a diary that shapes their motivation',
    info: `After each turn, each character present writes a **first-person diary entry**. A character's recent entries feed its motivation.

Runs one extra request per character present. Edit its prompt under **Prompts → Diary**.`,
  },
  diaryRecall: {
    label: 'Diary Recall',
    description: 'Recalls older diary entries relevant to the moment',
    info: `Characters recall the older entries most relevant to the moment, as well as their newest ones. An old rival remembers the last time you drew a blade.

- Same total entry count, so it costs **nothing extra**
- Uses the **Semantic Memory** model`,
  },

  // ── Output · Choices ────────────────────────────────────────────────────────
  continueTheStory: {
    label: 'Continue the Story',
    description: 'Adds a choice that nudges the story forward',
    info: `Shows a **[Continue the Story]** button under the choices. Like any choice, it puts its text in the action box, and you send it.

The story reads it as a request to keep going. Your persona doesn't do it.

**Always** keeps the button even when the **Choices** request is off.`,
  },

  // ── Output · Attachments ────────────────────────────────────────────────────
  imageAttachments: {
    label: 'Image Attachments',
    description: 'Lets you attach up to 4 images to an action or question',
    info: `Adds an attach button to the action box and to the **Ask a Question** field in Formaquestion. On an action, the images go with your action text, on that turn only.

- Each prompt's **Include Attachments** option decides which requests get them. **Narration** has it on by default.
- Your model must read images. A text-only model returns an error.
- An image over 1568 px on its long side is shrunk to that size before it's sent.`,
  },

  // ── Output · Performance ────────────────────────────────────────────────────
  concurrentRequests: {
    label: 'Concurrent Requests',
    description: 'Runs each turn’s follow-up requests at the same time',
    info: `Sends choices, stat updates, and the location change together instead of one after another. Requests between turns, like memory summaries, run together too.

- Faster turns on endpoints that handle parallel requests (e.g. LM Studio's **Parallel** setting)
- Turn off if a memory-tight local model slows down under the load`,
  },

  // ── Endpoints · Text ────────────────────────────────────────────────────────
  textPreset: {
    label: 'Preset',
    description: 'Selects which endpoint configuration is active',
  },
  endpointUrl: {
    label: 'Endpoint URL',
    description: 'Sends requests to your model server',
  },
  apiToken: {
    label: 'API Token',
    description: 'Authenticates you with this endpoint',
  },
  modelName: {
    label: 'Model Name',
    description: 'Names the model this endpoint should use',
  },
  contextWindow: {
    label: 'Context Window',
    description: 'Sets how many tokens the model keeps in context',
  },
  maxOutputTokens: {
    label: 'Max Output Tokens',
    description: 'Caps the tokens in each answer, not counting reasoning',
  },
  endpointTemperature: { label: 'Temperature', description: 'Overrides this endpoint’s temperature' },
  endpointRepetitionPenalty: { label: 'Repetition Penalty', description: 'Overrides this endpoint’s repetition penalty' },
  endpointTopP: { label: 'Top-p', description: 'Overrides this endpoint’s Top-p setting' },
  endpointTopK: { label: 'Top-k', description: 'Overrides this endpoint’s Top-k setting' },
  endpointMinP: { label: 'Min-p', description: 'Overrides this endpoint’s Min-p setting' },
  extraParams: {
    label: 'Extra Parameters',
    description: 'Adds JSON fields to every request to this endpoint',
    info: `Write one JSON object, for example a vendor's reasoning switch, \`top_a\`, \`chat_template_kwargs\` or a routing block.

A field the request already carries takes priority over the same field here. These fields only add what the request doesn't set.

You can't set \`model\`, \`messages\`, \`stream\`, \`tools\`, \`tool_choice\`, \`response_format\`, \`n\` or \`stop\`.

If the text has an error, requests go out without these fields.`,
  },

  // ── Endpoints · Image ───────────────────────────────────────────────────────
  enableImageGeneration: {
    label: 'Enable Image Generation',
    description: 'Shows the “Generate with AI” buttons',
  },
  sceneImages: {
    label: 'Scene Images',
    description: 'Generates an image of every turn automatically',
    info: `Renders the image after the turn's text is done. Your next action waits for it, because one GPU can't run the image model and the text model at the same time. Each turn then takes as long as your image server needs.

You can still generate a single scene yourself with **Generate Scene Image** in a turn's **More** menu.`,
  },
  imageProvider: {
    label: 'Provider',
    description: 'Selects which image server to send requests to',
    info: `- **ComfyUI**, **InvokeAI** and **Automatic1111 / Forge** run on your own machine
- **NovelAI** and **OpenAI-compatible** servers run in the cloud
- **OpenAI-compatible** works only in the desktop app`,
  },
  imageEndpointUrl: {
    label: 'Endpoint URL',
    description: 'Sends image requests to your server',
  },
  imageApiToken: {
    label: 'API Token',
    description: 'Authenticates you with this image endpoint',
  },
  imageModel: {
    label: 'Model',
    description: 'Selects which checkpoint generates the image',
  },
  promptPrefix: {
    label: 'Prompt Prefix',
    description: 'Prepends quality and style tags to every generated prompt',
  },
  negativePrompt: {
    label: 'Negative Prompt',
    description: 'Lists tags the image should avoid',
  },
  portraitSize: {
    label: 'Portrait Size',
    description: 'Sets the width and height of entity portraits',
  },
  landscapeSize: {
    label: 'Landscape Size',
    description: 'Sets the width and height of location images and thumbnails',
  },
  stepsCfg: {
    label: 'Steps / CFG',
    description: 'Sets sampling steps and prompt adherence',
  },
  imageSampler: {
    label: 'Sampler',
    description: 'Selects the sampling algorithm',
  },
  cleanTags: {
    label: 'Clean Up Tags',
    description: 'Rewrites scene and generated tags as plain lowercase words',
    info: 'Also removes weights and other prompt syntax, such as NovelAI’s `{tag}` or `1.5::tag ::`. Turn off to send your entity and location tags as you wrote them. Never changes the **Prompt Prefix** or **Negative Prompt**.',
  },
  faceFix: {
    label: 'Face Fix',
    description: 'Renders the faces again after the first image',
  },
  imageFileName: {
    label: 'File Name',
    description: 'Sets where ComfyUI saves each image in its output folder',
    info: `A \`/\` makes a folder. ComfyUI adds a counter and \`.png\`.

\`{world}\` \`{subject}\` (an entity's or location's name, or \`turn-12-scene\`) \`{turn}\` \`{preset}\`

A custom workflow uses it where its save node's prefix is \`%prefix%\`.`,
  },
  imageWorkflow: {
    label: 'Workflow',
    description: 'Replaces the default ComfyUI graph with one exported in API format',
  },
  invokeBoard: {
    label: 'Board',
    description: 'Files generated images under an InvokeAI board',
    info: '**Uncategorized** is InvokeAI\'s own default board',
  },
  invokeEncoder: {
    label: 'Qwen3 Encoder',
    description: 'Selects the text encoder this base requires',
  },
  // One row, but the label names the base it belongs to — so both spellings are guarded rather than one
  // of them being a literal at the call site.
  invokeVaeZImage: {
    label: 'Z-Image VAE',
    description: 'Selects the VAE this base requires',
  },
  invokeVaeAnima: {
    label: 'Anima VAE',
    description: 'Selects the VAE this base requires',
  },

  // ── Endpoints · Local engine ────────────────────────────────────────────────
  localModel: {
    label: 'Local Model',
    description: 'Chooses which downloaded model the engine runs',
  },
  localContextSize: {
    label: 'Context Size',
    description: 'Sets how much recent story the model can see',
    info: `Context is the model's working memory, measured in tokens (word pieces). Everything the model reads each turn must fit in it.

More context uses more **VRAM**. If a model doesn't fit, lower this first.`,
  },
  localGpuLayers: {
    label: 'GPU Layers',
    description: 'Chooses how much of the model runs on the GPU',
    info: `Each of the model's layers runs on the GPU or the CPU. A layer on the GPU runs faster, but takes VRAM.

- **Auto** offloads as many layers as fit
- **Max** offloads the whole model. Use it to split across GPUs. It can run out of VRAM
- **Custom** sets an exact count`,
  },
  localLayers: {
    label: 'Layers',
    description: 'Sets how many layers to offload',
  },
  localGpu: {
    label: 'GPU',
    description: 'Runs the model on the GPU',
    info: 'Recommended. Uncheck to run the model on the CPU instead. That\'s slower, but works without a capable GPU.',
  },
  localGpuDevice: {
    label: 'GPU Device',
    description: 'Chooses which GPU the engine loads models onto',
    info: `- **Auto** uses your discrete GPU. With more than one, it uses all of them. With none, it uses the integrated GPU
- **All GPUs** always uses every GPU, so a large model can split across them
- Pick a GPU by name to use only that one

The **Engine device** line above shows the result.`,
  },
  localEngineBackend: {
    label: 'Backend',
    description: 'Chooses whether the engine runs on CUDA or Vulkan',
    info: `CUDA and Vulkan are two versions of the engine. On NVIDIA cards, CUDA is often faster.

- **Auto** uses CUDA once it's downloaded. Beside a second graphics card, it uses Vulkan, so both cards stay in use
- **Vulkan** always uses the version that comes with Formamorph
- **CUDA** needs the CUDA download first

The **Engine device** line above shows the result.`,
  },
  localCuda: {
    label: 'CUDA',
    description: 'Downloads the CUDA version of the engine for your NVIDIA card',
  },
  localFlashAttention: {
    label: 'Flash Attention',
    description: 'Saves VRAM and often runs faster',
    info: `A faster way for the model to read its context. The result is the same, and the work uses less memory.

Turn it off only if an old GPU or backend can't run it.`,
  },
  localParallelRequests: {
    label: 'Parallel Requests',
    description: 'Sets how many requests the model answers at once',
    info: `After the narration, a turn sends several follow-up requests: choices, stat changes, the location check. Sets how many of them the model answers at the same time instead of one after another.

A higher value speeds up a turn. With **Unified KV Cache** on, the requests share one context, so a long request leaves less room for the others. With it off, each request gets the full **Context Size**, and the context uses more VRAM.`,
  },
  localUnifiedKvCache: {
    label: 'Unified KV Cache',
    description: 'Lets parallel requests share one context',
    info: `Keeps one context that all parallel requests share, so extra requests add no VRAM. A long request leaves less room for the others.

Turn it off to give each request the full **Context Size**. The context then uses **Parallel Requests** times more VRAM.`,
  },
  localKCacheType: {
    label: 'K Cache Type',
    description: 'Trades a little quality for a longer context',
    info: `Sets the precision of the context's key half. **Q8_0** and **Q4_0** shrink it, so a longer **Context Size** fits in the same VRAM.

**F16** is full precision. Lower values can make the story read a little worse over a long context.`,
  },
  localVCacheType: {
    label: 'V Cache Type',
    description: 'Trades a little quality for a longer context',
    info: `Sets the precision of the context's value half. **Q8_0** and **Q4_0** shrink it, so a longer **Context Size** fits in the same VRAM.

A lower value needs **Flash Attention** on.`,
  },
  localKvCacheInRam: {
    label: 'KV Cache in RAM',
    description: 'Frees VRAM, but replies get much slower as the story grows',
    info: `Moves the context from VRAM to system RAM, so the model's weights get the VRAM. Replies get much slower, and the slowdown grows as the context fills.

Try a smaller **K Cache Type** and **V Cache Type** first. Use this only when the model still doesn't fit.`,
  },
  localContextOverflow: {
    label: 'Context Overflow',
    description: 'Chooses what happens when the story is longer than the context',
    info: `- **Truncate Middle** keeps the system prompt and your first message, and drops messages from the middle
- **Rolling Window** keeps the system prompt and drops the oldest messages first
- **Stop at Limit** drops nothing and stops the request with an error

The model never sees part of a message.`,
  },
  localAutoLoad: {
    label: 'Auto-Load',
    description: 'Loads the top Installed model when the engine is in use',
    info: 'Each download also loads when it finishes.\n\nWithout it, no model loads until you press **Load**, and the engine uses no VRAM until then.',
  },
  localTemperature: {
    label: 'Temperature',
    description: 'Sets how randomly the model picks each word',
    info: `Sets how often the model picks a less likely word. Low values pick the likeliest word. High values give rare words a chance.

Around 0.7 fits most story models. Above 1.2 the text can lose coherence.`,
  },
  localMaxTokens: {
    label: 'Max Output Tokens',
    description: 'Caps the tokens in each answer, not counting reasoning',
    info: 'An answer that hits the cap ends at the last full sentence',
  },
  localTopP: {
    label: 'Top-p',
    description: 'Trims unlikely words below a probability cutoff',
    info: `The model picks from the smallest set of words whose chances add up to P.

1 turns it off.`,
  },
  localTopK: {
    label: 'Top-k',
    description: 'Limits sampling to the K most likely tokens',
    info: `The model picks each word from only the K best candidates. A low value keeps the text focused. A high value allows more variety.

0 turns it off.`,
  },
  localMinP: {
    label: 'Min-p',
    description: 'Drops tokens far below the top token’s probability',
    info: `Sets the cutoff as a fraction of the best candidate's probability. The cutoff is strict when the model is confident and loose when it isn't.

0 turns it off.`,
  },
  localRepetitionPenalty: {
    label: 'Repetition Penalty',
    description: 'Penalizes repeated words. 1 turns it off.',
    info: `The model pays a small cost to reuse words it already wrote, so it picks new phrasing.

Small steps matter: 1.05 to 1.15 is typical. High values can break names and punctuation.`,
  },

  // ── Prompts · Options ───────────────────────────────────────────────────────
  verbatimTurns: {
    label: 'Verbatim Turns',
    description: 'Sets how many recent turns stay word-for-word',
    info: 'Turns older than these reach the AI as a summary',
  },
  customTemperature: {
    label: 'Custom Temperature',
    description: 'Overrides this prompt’s sampling temperature',
  },
  customRepetitionPenalty: {
    label: 'Custom Repetition Penalty',
    description: 'Overrides this prompt’s repetition penalty',
  },
  reasoningBudget: {
    label: 'Reasoning Budget',
    description: 'Sets reasoning tokens as a percent of the endpoint’s “Max Output Tokens”',
    info: 'Reasoning gets these tokens in addition to the answer, so the answer keeps its full length. Above 100%, the model can reason longer than one full reply.',
  },
  promptNativeReasoning: {
    label: 'Native Reasoning',
    description: 'Sets whether this prompt reasons, and how hard',
    info: `Uncheck and this prompt does no reasoning. Only applies to models with native reasoning.

- The **Native Reasoning** row under Settings → Output turns reasoning off on every prompt
- **Global** uses that row's strength
- **Model Default** sends no hint`,
  },
  promptEndpoint: {
    label: 'Endpoint',
    description: 'Routes this prompt to a specific endpoint',
  },
  promptAttachments: {
    label: 'Include Attachments',
    description: 'Sends the images attached to your action with this prompt',
  },
  promptMaxOutput: {
    label: 'Max Output',
    description: 'Overrides the token cap on this prompt’s answer, not counting reasoning',
  },

  // ── Prompts · Narration messages ────────────────────────────────────────────
  recapMessage: {
    label: 'Recap Message',
    description: 'Asks for the story so far in one exchange',
    sentWhen: 'Sent in the narration history once Memory Summaries has condensed older turns',
    info: 'The question the story recap answers. The reply is pre-written from the summaries, so the AI reads the story so far as its own words.',
  },
  nowMessage: {
    label: 'Now Message',
    description: 'Closes the recap with where things stand now',
    sentWhen: 'Sent in the narration history at the end of the recap’s reply',
    info: `The recap is all past tense. Without this message, the AI can treat an ongoing scene as one you only now entered.

Each chip adds its own clause and is left out when it has no value. Any mix of chips still reads as a sentence.`,
  },
  recallMessage: {
    label: 'Recall Message',
    description: 'Frames a recalled scene as the past',
    sentWhen: 'Sent in the narration history when Scene Recall recalls an old turn',
    info: 'Sent right after the recap, with the old turn’s full narration as the reply. The wording must mark the scene as past. An unframed old scene can overrule what the recap says happened since.',
  },
  actionListMessage: {
    label: 'Since Last Turn Message',
    description: 'Introduces what you did outside the action box',
    sentWhen: 'Sent when Since Last Turn lists anything for the AI',
    info: 'Comes before one line for each action Since Last Turn tells the AI, such as an item you used',
  },
  effectsMessage: {
    label: 'Effects Message',
    description: 'Introduces the Effects on your persona',
    sentWhen: 'Sent with your action whenever your persona is under an Effect',
    info: 'Comes before one line for each Effect on your persona, with its name, time left, and what it does. Effects on anyone else in the scene stay in the System Prompt.',
  },
  directionMessage: {
    label: 'Direction Message',
    description: 'Marks bracketed text as your direction, not speech',
    sentWhen: 'Sent with your action whenever it contains [square brackets]',
    info: 'Tells the AI the bracketed text is you directing the scene as the author, not something your persona says',
  },

  // ── Prompts · Overview ──────────────────────────────────────────────────────
  presetAuthor: {
    label: 'Author',
    description: 'Name who wrote the preset',
  },
  presetDescription: {
    label: 'Description',
    description: 'Explain what the preset changes and how to use it',
  },
  presetTags: {
    label: 'Tags',
    description: 'Label the preset by style and purpose',
  },
  presetModels: {
    label: 'Models',
    description: 'List the models this preset works well with',
  },

  // ── Data · Saves ────────────────────────────────────────────────────────────
  autosave: {
    label: 'Autosave',
    description: 'Saves after every turn to the world\'s autosaves',
    info: `- Named by turn
- Never touches your manual saves
- Appears under **Load Game** with an **Auto** tag
- Starts once the opening scene finishes`,
  },
  autosaveSlots: {
    label: 'Autosaves Kept',
    description: 'Keeps this many autosaves per world, replacing the oldest',
  },

  // ── Data · Authoring ────────────────────────────────────────────────────────
  editorAutoSave: {
    label: 'Autosave',
    description: 'Saves your world while you edit it',
    info: `- Saves after a large run of edits or a short pause
- **Save** and **Ctrl+S** still save right away
- A new world waits for your first save
- The **Save** menu in the World Editor has the same switch`,
  },
  editorAutoSavePause: {
    label: 'Autosave Pause',
    description: 'Waits this long after your last edit before saving',
    info: 'A longer pause saves less often, so more edits stay unsaved',
  },
  backupRestore: {
    label: 'Backup & Restore',
    description: 'Saves your data to a file, or restores it from one',
    info: 'A backup holds your worlds, saves, library entities and library dictionaries. Make one before you update the app or move to a new device.',
  },
  authoringTour: {
    label: 'Authoring Tour',
    description: 'Guides you through building a new world, one field at a time',
    info: "Opens the **World Editor** on a new world with an example for every step. Your other worlds don't change.",
  },

  // ── Data · Privacy ──────────────────────────────────────────────────────────
  dailySendEnabled: {
    label: 'Daily Check-In',
    description: 'Sends a daily count that helps decide where development time goes',
    info: `Daily counts show how many players come back each day and month, and on which platforms and app versions. They show which platforms need the most support and whether an update keeps players or loses them.
- Sends a random ID for this copy of the app, plus the app version and platform
- Sends your device language
- Sends your **AI Language** setting as a language from its list or "other," never the text you type
- The server stores a scrambled form of the ID and keeps only totals after each month
- Sends no play data, worlds, or account details
- Starts after you accept the adult-content warning`,
  },
} as const satisfies Record<string, SettingCopy>;

/** Buttons inside the modal, kept here so their casing is guarded alongside the row labels. */
export const SETTINGS_BUTTONS = {
  resetSizeSpacing: 'Reset Size & Spacing',
  resetToTheme: 'Reset to Theme',
  restoreDefaultWorlds: 'Restore Default Worlds',
  clearCachedImages: 'Clear Cached Images',
  resetTutorials: 'Reset Tutorials',
  startAuthoringTour: 'Start Authoring Tour',
  backUp: 'Back Up',
  restoreBackup: 'Restore',
  resetAiEndpoint: 'Reset AI Endpoint',
  troubleConnecting: 'Trouble Connecting?',
  howToSetUp: 'How to Set Up',
  howToGetThis: 'How to Get This',
  resetToDefaults: 'Reset to Defaults',
  manageModels: 'Manage Models…',
  saveReloadModel: 'Save & Reload Model',
  retryWithSettings: 'Retry With These Settings',
} as const;

/** Status text the modal draws where a group of controls would be. */
export const SETTINGS_NOTES = {
  characterMentionsEnglishOnly: 'Works only when “AI Language” is English',
  contributeAgeGate: 'Confirm you’re 18 or older to contribute',
  imageGenerationOff: 'Image generation is off. Select “Enable Image Generation” to turn it on.',
  imageModelFromWorkflow: `Shows the model the workflow loads. Change it in **${SETTINGS_COPY.imageWorkflow.label}** under **Advanced**.`,
  imageFileNameNoPrefix: `Add \`%prefix%\` to the save node in **${SETTINGS_COPY.imageWorkflow.label}** to use this setting`,
} as const;

/** Every confirmation the modal raises. Bodies are sentences and carry their own punctuation. */
export const SETTINGS_CONFIRMS = {
  resetSizeSpacing: {
    title: 'Reset Size & Spacing',
    description: 'Reset the narration text size and line spacing to their defaults?',
  },
  restoreDefaultWorlds: {
    title: 'Restore Default Worlds',
    description: "Bring back the bundled worlds you've deleted? The worlds you still have stay as they are, and nothing you made or imported changes.",
  },
  clearCachedImages: {
    title: 'Clear Cached Images',
    description: "Delete the downloaded copies of images that worlds link to rather than store? They'll be downloaded again next time you're online. Nothing in your worlds or saves is affected.",
  },
  resetTutorials: {
    title: 'Reset Tutorials',
    description: "Show the one-time tutorial popovers again? They explain a screen's controls the first time you meet them. Nothing in your worlds or saves is affected.",
  },
  resetAiEndpoint: {
    title: 'Reset AI Endpoint',
    description: 'Reset the endpoint URL, model name, API token, limits, and Extra Parameters to their defaults?',
  },
  resetWorkflow: {
    title: 'Reset Workflow',
    description: 'Reset the ComfyUI workflow to the default graph? Your custom workflow will be lost.',
  },
  resetTagPrompt: {
    title: 'Reset Tag Prompt',
    description: 'Reset the image tag prompt to its default? Your edits will be lost.',
  },
} as const satisfies Record<string, ConfirmCopy>;

export type SettingCopyKey = keyof typeof SETTINGS_COPY;

/**
 * The options of the segmented rows. These rows show the picked option's `help` in place of the row
 * description, which moves to the label's `ⓘ` — two lines in the same column read as one confused block.
 */
export const SETTINGS_OPTIONS = {
  theme: [
    { value: 'light', label: 'Light', help: 'Always uses the light color scheme' },
    { value: 'dark', label: 'Dark', help: 'Always uses the dark color scheme' },
    { value: 'system', label: 'System', recommended: true, help: 'Follows your operating system’s light or dark setting' },
  ],
  characterMentionsModel: [
    { value: 'auto', label: 'Auto', recommended: true, help: 'Picks “Big” when your graphics card runs it fast enough, “Small” otherwise' },
    { value: 'big', label: 'Big', help: 'Reads most accurately, with a larger download and a fast graphics card' },
    { value: 'small', label: 'Small', help: 'Runs well on any device, with a smaller download' },
  ],
  paragraphLimit: [
    {
      value: 'none', label: 'None',
      help: 'Lets the model write until it finishes or hits the token cap',
      detail: 'Sends no limit. A reply that hits **Max Output Tokens** stops at the last full sentence, so a long turn can stop without a real ending.',
    },
    { value: 'single', label: 'Single', help: 'Writes one paragraph per turn, stopping at the first line break' },
    {
      value: 'auto', label: 'Auto', recommended: true,
      help: 'Scales the paragraph count to your Max Output Tokens',
      detail: 'Scaled to your **Max Output Tokens**, so the model plans an ending that fits the budget',
    },
  ],
  thinking: [
    {
      value: 'off', label: 'Native',
      help: 'Adds nothing, so reasoning models think as they normally would',
      detail: 'Adds nothing to the prompt. A reasoning model thinks the way it normally would, and every other model answers immediately. One request per turn.',
    },
    {
      value: 'inline', label: 'Inline',
      help: 'Reasons privately before narrating, in the same request',
      detail: 'Reasons privately, then narrates, in the same request. That\'s one fewer round trip than **Planning**.\n\nThe reasoning is saved either way. Turn on **Show Reasoning** to read it.',
    },
    {
      value: 'precall', label: 'Planning', recommended: true,
      help: 'Plans the narration in a separate request before it\'s written',
      detail: 'Plans the turn in its own request before the narration is written. The most reliable option for small models, which struggle when asked to plan and write at once.\n\nCosts one extra request per turn.',
    },
    {
      value: 'staged', label: 'Staged',
      help: 'Highest quality, slowest',
      detail: 'Runs three steps before the narration, each with its own prompt. **Director** picks who is in the scene, **Character** plans each one\'s motivation, and **Storyboard** turns that into one plan.\n\n- Several extra requests per turn, so it\'s the slowest option\n- The best at keeping a cast consistent\n- **Limit Active Characters** caps how many characters plan',
    },
  ],
} as const satisfies Record<string, readonly SettingOptionCopy[]>;

/**
 * The two short notes a Native Reasoning control shows in place of, or under, its switch. Which one applies
 * is the capability record's answer: a model that cannot reason, or an endpoint that refuses to switch
 * reasoning off.
 */
export const REASONING_NOTES = {
  never: 'This model doesn’t support reasoning, so there’s nothing to configure',
  always: 'This model always reasons, so it can’t be switched off',
  globalOff: 'Off on every prompt while Native Reasoning under Settings → Output is unchecked',
} as const;

export const TOOLS_NOTES = {
  unsupported: 'Your text endpoint doesn’t support Tools, or support isn’t confirmed yet',
} as const;

/** The Recheck control on the muted Native Reasoning and Tools rows. */
export const CAPABILITY_RECHECK = {
  checkedFor: (model: string) => `Checked for ${model}`,
  recheck: 'Recheck',
  checking: 'Checking…',
} as const;

/**
 * Help for the native-reasoning levels, keyed by value rather than listed as options: which levels appear
 * is decided per endpoint by `reasoningTabs`, which owns their short tab labels. Held to the same rules as
 * an option's `help`. The caveat that any of this needs a reasoning model is a property of the control, so
 * it lives once in the row's `ⓘ` rather than closing all eight of these.
 */
export const REASONING_EFFORT_HELP = {
  auto: 'Sends no hint, so the model decides',
  none: 'No native reasoning',
  minimal: 'Minimal effort',
  low: 'Low effort',
  medium: 'Medium effort',
  high: 'High effort',
  xhigh: 'Extra-high effort',
  max: 'Maximum effort',
} as const satisfies Record<string, string>;
