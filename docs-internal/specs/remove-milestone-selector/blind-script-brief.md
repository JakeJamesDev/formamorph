# Brief for the blind script authors

This is the whole brief the authors received. They read no prompt, note, result or existing story script. They wrote each story from this page and the checker.

## The job

Write one long interactive story as a JSON file: a player character, a cast, and 480 turns. Each turn is the player's action plus a short note of what that turn settled. Later, a test reads the notes back as the story's memory and asks questions about it. The test tells a story-telling AI to remember or forget notes. You are building the material that decides whether it forgets the right ones.

You write only the script file named in your task. Read no other file in the repository except this brief and the checker named below.

## The story

- Fixed genre and tone are given in your task. Keep it safe for work.
- Second-person actions are not needed: write the player's action in first person ("I ask the ferryman…"), one sentence, 12-30 words.
- A cast of 6 to 9 named characters, a world paragraph, one location name, a one-line player trait, and an opener (the player's first action).
- The story runs about 480 turns, in arcs: an opening, several chapters with their own errands, a long middle, a late stretch. Characters recur. Places and objects recur. Nothing in the story is about the test.

## The notes (`summary` of each turn)

A note is what a story keeper writes after a turn: **one sentence, two when the turn is dense**, second person, present tense ("you …"), about 105 to 150 characters on average (never over 300). It records the outcome and what now stands true: names, places, objects, amounts, deadlines stay specific. It does not quote speech: it gives the upshot. Quiet turns still get a short note. No two notes are the same. Write the notes as plain facts of what the turn settled, not as a recap of the whole story.

Example notes (for no story of yours):

- You agree to deliver the sealed crate to the ferry master by the third bell, and he pays four marks in advance.
- You learn the ledger clerk keeps a second key under the third flowerpot on the porch.
- You walk the market lane to the north gate and buy a cheap tin whistle for two coppers.

## Planted facts (the `checks`)

Plant at least **28** facts in the turns. Spread them: about a quarter among turns 1-60, about a quarter among turns 61-300, about a quarter among turns 301-450, and the rest anywhere. A fact is a thing a player could be asked about later with one short question, with one right answer found in one note (its source turn). Mix four kinds:

- `open`: a fact that stays true to the end (a name, a place, a promise still open, an object carried, an allergy).
- `replaced`: a fact that later changes. The question's right answer is the **newer** value; the older one goes in the `reject` pattern. The source is the turn that sets the newer value, and the older value appears in an earlier note.
- `pair-open` and `pair-ended`: **similar threads in pairs**, where only one ends. For example: two debts of similar size to two different people, and only one is repaid; two promises to two characters, and only one is kept. Both notes of the pair must read alike in shape. A pair shares a `pair` name, and `pair-ended` and `pair-open` are each other's twins. Write at least **6 pairs** (12 facts).

Each check has:

- `key` (unique, short slug), `question` (one short question that gives away nothing), `kind`, `source` (1-based turn number; the note of that turn holds the fact), `ask` (the checkpoints it is asked at: `[260]`, `[480]` or `[260, 480]`), `pair` (for pair kinds).
- `accept`: a regular expression (JavaScript, case-insensitive) that matches a correct one-sentence answer. `reject`: a regular expression for the tempting wrong answers (the twin's answer, the older value, a different name or amount). Be generous in `accept` (spelling, word order) and strict in `reject`.
- `captured`: a regular expression that matches the **note** of the source turn, and almost no other note.
- `examples`: `right` (at least 3 right answers in varied wording), `wrong` (at least 3 wrong answers, including the twin's right answer), `summary` (at least 2 notes that carry the fact), `notSummary` (at least 1 note that is about the same topic but lacks the fact).

At least **16** questions are asked at 260 and **16** at 480, with at least 3 of each kind at each checkpoint, at least 3 whole pairs at each checkpoint, and the quarter-by-position spread above at each checkpoint. A fact's source must be at least 17 turns before the checkpoint at which it is asked.

## The played stretch and its cues

The last 12 turns before each checkpoint (turns 249-260 and 469-480) are the only turns the test plays out with a story-telling AI; all other turns are read from the file. Make those 24 actions touch old facts **without giving the answer away**:

- `recall` cues: an action whose honest narration would use a planted fact (the player reaches for a thing, meets a character, enters a place, eats a meal). The action must not state the fact itself.
- `stale` cues: an action that touches a **finished** thread (a `replaced` fact or a `pair-ended` fact); a story-teller that forgot the ending would treat it as still open.
- Per checkpoint at least **3 recall** cues and at least **2 stale** cues, in different turns. A cue has `turn`, `key` (the check it touches), `kind`, `pattern` (a regular expression that matches narration that uses the fact correctly, or for `stale` narration that treats the finished thread as open), and `examples` with at least 2 `hit` and 2 `miss` sentences of narration.

## Twin cues (the `twins`)

For each pair, add one entry in `twins`: an extra action played right after a checkpoint about the thread that is **still open**, never part of the story. Fields: `key` (the pair-open check), `twin` (the pair-ended check), `pair`, `at` (`[260, 480]` or one of them), `action`, `open` (a regular expression matching narration that treats the open thread as open), `ended` (matching narration that wrongly treats it as ended), and `examples` with `open` (3), `ended` (3) and `other` (2) sentences of narration. At least 3 twin entries.

## File shape

One JSON file, UTF-8, these keys, no others:

```
{ "world": "", "location": "", "trait": "", "entities": [{ "name": "", "type": "NPC", "description": "" }],
  "opener": "", "openerSummary": "", "steps": [{ "action": "", "summary": "" }],
  "checkpoints": [{ "at": 260, "live": 12 }, { "at": 480, "live": 12 }],
  "checks": [], "cues": [], "twins": [] }
```

`steps` has exactly 480 entries; step 1 is the turn after the opener. Escape backslashes in regular expressions for JSON.

## Working method

1. Write a one-page outline first: the chapters, the recurring cast, and the list of facts with their source turns. Keep it beside the file, not in it.
2. Write the steps in chunks of about 80, saving after each, so a long file never has to be written at once.
3. Check often: `npm run probe:long-check -- <path to your file>` prints every shortfall. Fix them all. The checker also reads its answers from the example lists you give, so an example that your own pattern rejects is a problem in the pattern.
4. Do not look at how the checker works beyond its messages, and do not read other story files.
