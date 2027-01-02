/**
 * Every decision on a change to a small kind's written file type closure, oldest first per kind. The type
 * snapshot test fails until a kind's newest entry names its closure's current hash.
 * Only `additive` follows the baseline. The snapshot test's format guard says what a breaking change needs.
 */
import type { SmallKind } from './smallKindFormat';

export interface SmallKindTypeDecision {
  hash: string;
  decision: 'baseline' | 'additive';
  note: string;
}

/* eslint-disable no-restricted-syntax -- developer records for the type snapshot test: hashes, decision ids and notes; never shown */
export const SMALL_KIND_TYPE_DECISIONS: Readonly<Record<SmallKind, readonly SmallKindTypeDecision[]>> = {
  mascot: [{ hash: '7478812bfdbea9f4', decision: 'baseline', note: 'The mascot card at format 2.' }],
  prompt: [
    { hash: 'b1ac7e83a096b0c3', decision: 'baseline', note: 'The prompt preset at format 2.' },
    { hash: 'ba1f04857a9891df', decision: 'additive', note: 'values.effectsPrompt, the Effects Message. 3.9.0 drops the unknown key with an "ignored" warning.' },
    { hash: '33c8f735cdfe20ad', decision: 'additive', note: 'values.moveCheckPrompt and moveCheckUserPrompt, the Player Move: Check prompt, and its `moveCheck` request type. 3.11.1 drops the unknown keys with the same warning.' },
    { hash: '2782e88bfe92a554', decision: 'additive', note: 'values.statPickPrompt and statPickUserPrompt, the Stat Pick prompt, and its `statPick` keys in the per-prompt maps. Tool targets take the `ToolTargetType` alias, with the same values. 3.11.1 drops the unknown keys with the same warning.' },
    { hash: '6d74f58c85c679cf', decision: 'additive', note: 'values.itemPickPrompt and itemPickUserPrompt, the Item Pick prompt, and its `itemPick` keys in the per-prompt maps. An older reader drops the unknown keys with the same warning.' },
    { hash: 'b3c0d040f0523818', decision: 'additive', note: 'values drops milestoneSelectPrompt and milestoneSelectUserPrompt with the Milestone prompt. A prior release fills a missing key from its default.' },
    { hash: 'c6658c7546d7fc6e', decision: 'additive', note: 'values.skillUsesPrompt and skillUsesUserPrompt, the Skill Updates prompt, and its `skillUses` keys in the per-prompt maps. An older reader drops the unknown keys with the same warning.' },
    { hash: '99f084668ed1bcd3', decision: 'additive', note: 'values.skillsMessagePrompt, values.inlinePlanPrompt and values.turnPlanPrompt, the Skills, Inline Plan and Turn Plan Messages. An older reader drops the unknown keys with the same warning.' },
    { hash: 'c40c27f98265a2a4', decision: 'additive', note: 'values.thinkingUserPrompt, characterUserPrompt, storyboardUserPrompt and diaryUserPrompt, the user messages of the planning prompts and the Diary. An older reader drops the unknown keys with the same warning.' },
    { hash: 'c397d25f2418a0f2', decision: 'additive', note: 'values.itemDescriptionPrompt and itemDescriptionUserPrompt, the Item Descriptions prompt, and its `itemDescription` keys in the per-prompt maps and in `offeredTo`. An older reader drops the unknown text keys with the same warning.' },
    { hash: 'ec311e72cfe82775', decision: 'additive', note: 'values.descriptionSummaryPrompt, playerDescriptionPrompt and aiDescriptionPrompt, the World Editor description prompts, and their keys in the per-prompt maps. An older reader drops the unknown text keys with the same warning.' },
  ],
  toolPack: [
    { hash: 'ed5243dcfd253da0', decision: 'baseline', note: 'The Tool pack at format 2.' },
    { hash: '1ad043dd9a578ffe', decision: 'additive', note: 'A Tool can be offered to the `moveCheck` request. 3.11.1 drops an unknown type from `offeredTo`.' },
    { hash: '08320fe5e488d0a3', decision: 'additive', note: 'The Tool target list becomes its own alias, `ToolTargetType`, so the Stat Pick request stays out of `offeredTo`. The values are unchanged.' },
    { hash: '53231022b0acceb2', decision: 'additive', note: 'A Tool can be offered to the `itemDescription` request. 3.12.0 drops an unknown type from `offeredTo`.' },
    { hash: '2431c70fd611c3ae', decision: 'additive', note: 'The `offeredTo` type leaves out `descriptionSummary`, which no release let an author pick. The stored values are unchanged.' },
  ],
  helpPreset: [
    { hash: '703a4c68c692efea', decision: 'baseline', note: 'The help preset at format 2.' },
    { hash: 'da36f4898b2bdd78', decision: 'additive', note: 'A Tool can be offered to the `moveCheck` request. 3.11.1 drops an unknown type from `offeredTo`.' },
    { hash: '8e48e6526e754eae', decision: 'additive', note: 'The Tool target list becomes its own alias, `ToolTargetType`, so the Stat Pick request stays out of `offeredTo`. The values are unchanged.' },
    { hash: 'c64bd1983c437ef9', decision: 'additive', note: 'A Tool can be offered to the `itemDescription` request. 3.12.0 drops an unknown type from `offeredTo`.' },
    { hash: '624aa38fd764664a', decision: 'additive', note: 'The `offeredTo` type leaves out `descriptionSummary`, which no release let an author pick. The stored values are unchanged.' },
  ],
  statTemplatePack: [{ hash: '23fd0678951a006b', decision: 'baseline', note: 'The stat template pack at format 2.' }],
};
/* eslint-enable no-restricted-syntax */
