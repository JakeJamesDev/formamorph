# 🪄 World Editor: Skills
<!-- keywords: skills, abilities, spells, moves, powers, techniques, cast, heal, attack move, special move, combat -->
<!-- route: worldEditor.skills -->

> 🛠️ Part of the [World Editor](WorldEditor) guide.

A Skill is a named action an entity can take: Heal, Drain Life, Shield Wall. Each one is defined once on the **Skills** tab, in the **Combat** section, and any number of entities can have it.

> 🎲 In play, you can use a Skill from the **Skills** tab, or write that you use one. Other entities use theirs in the story. See [How a Skill Works in Play](#how-a-skill-works-in-play).

## Why it exists
<!-- keywords: fixed rules, same every time, spell cost, stat cost, narrator decides, consistent abilities -->

Written only in a description, "she can heal" leaves the cost and the result to the AI. A Skill sets them: what it costs, how long until its next use, which entities it reaches, how often it hits, and what it changes.

## How a Skill Works in Play
<!-- keywords: use a skill, cast a spell in game, skill missed, skill did nothing, could not use, companion heals me, log -->

1. Before the AI writes, Formamorph works out whether each Skill of the player and each entity present would hit, miss or can't be used. The AI is told.
2. The AI writes the story with those outcomes.
3. The **Skill Updates** prompt reads the story and finds which Skills were used, and on whom.
4. Each use pays its cost, starts its cooldown and, if it hit, makes its changes.

- The **Logs** tab shows each use, whether it missed, and what changed. If the story uses a Skill that can't be used, the log says so and nothing changes.
- One entity can use the same Skill once per turn.
- Regenerating a turn's stats keeps its Skill uses and their outcomes.
- A Skill used from the **Skills** tab hits or misses when the player sends their action. The AI then writes the result into the story. See [Use a Skill from the Skills tab](How-to-Play#use-a-skill-from-the-skills-tab).

## How to Add a Skill
<!-- keywords: create skill, new skill, make skill, add spell, add ability, add move -->
<!-- route: worldEditor.skills#list-toolbar -->

1. Open the **Skills** tab under **Combat**.
2. Type the Skill's name in the **Filter Skills** box.
3. Select the **Add to Skills** icon button (+), then **Add Skill**.
4. The new Skill opens in the panel. Set its cost, target and success chance on the **Use** tab.
5. On the **Results** tab, select **Add a result…** to add what it changes.
6. Select **Save**.

- With the box empty, the new Skill is named "New Skill".
- Drag a Skill by its grip to change the order of the list.
- Search results show Skills only, and you can't drag them.
- Use the row's buttons to duplicate or delete a Skill. Deleting a Skill also takes it from every entity that has it, and from every trait, item and Effect that gives it.

An entity can use only the Skills it has. See [Give a Skill to an Entity](#give-a-skill-to-an-entity) and [Give a Skill with a Trait, an Item or an Effect](#give-a-skill-with-a-trait-an-item-or-an-effect).

## Skill Groups
<!-- keywords: skill group, skill folder, spell school, organize skills, sort skills, nest groups, delete group, move skill into group -->
<!-- route: worldEditor.skills#list-toolbar -->

**Advanced mode only.** The **+** button's menu also has **Add Group**.

1. Select the **+** button, then **Add Group**.
2. Type the **Group Name** in the panel.
3. Drag a Skill by its grip under the group, a little to the right. Drag a group the same way to put it inside another group.

- 🗂️ Groups are for the editor only. The AI and the player never see them.
- 🗑️ When you delete a group, its Skills and groups move up into its place.
- 📋 When you duplicate a group, you also copy everything inside it.
- 👁️ Groups that a world already has also show in Simple mode.

## Profile
<!-- keywords: skill name, skill description, ai description, what the ai reads -->
<!-- route: worldEditorSkill.profile -->

| Field | What it holds |
|---|---|
| **Name** | The Skill's name |
| **Player-Facing Description** | What the Skill does, for the player |
| **AI Description** | What the Skill does in a few words, for the AI |

## Use
<!-- keywords: skill cost, mana, stamina, cooldown, recharge, target, area of effect, all enemies, all allies, combat only, out of combat, hit chance, accuracy, miss, requirements, who can use -->
<!-- route: worldEditorSkill.use -->

The **user** is whoever uses the Skill.

| Field | What it does |
|---|---|
| **Cost** | The stat the user pays with, and how much. **Free** costs nothing. |
| **Cooldown** | The story time before the same user can use the Skill again |
| **Target** | Which entities it reaches: **The User**, **One Entity**, **All Allies**, **All Enemies** or **All Entities Here** |
| **Where** | **Combat**, **Out of Combat**, or **Both** |
| **Success Chance** | How often a use hits. At 100% it always hits. |
| **Requirements** | What must be true for the user to use it. With no requirements, it's always usable. |

- 🎯 A miss gives no results. It still costs, and it still starts the cooldown.
- 🤝 **All Allies** and **All Enemies** follow the user's side. **All Entities Here** includes the user.
- 🧍 A requirement with no owner checks the user.

## Results
<!-- keywords: skill effects, damage, healing, drain, apply effect, cure, cleanse, dispel, remove poison, on the user, on the target -->
<!-- route: worldEditorSkill.results -->

The **Results** tab lists what a hit does as sentences, in the order you add them. Select an underlined part to change it.

To add a row, select **Add a result…**, then pick **Add Stat**, **Add Effect** or **Remove Effects**.

| Row | Reads | What it does |
|---|---|---|
| 📈 **Stat** | *On the target, modify Vigor by +5* | Changes a stat's **Value** or **Max** by an amount, for good. The amount can [scale with stats](#scale-a-skill-with-stats). |
| ⏳ **Effect** | *On the target, apply Poison* | Applies an [Effect](World-Editor-Effects). It can set its own duration and power. |
| 🧹 **Remove Effects** | *On the target, remove Poison* | Ends one Effect, or every Effect with a tag |

- 🔁 Select **On the target** to switch the row to **On the user**. Drain Life uses both: it takes Vigor from the target and gives it to the user.
- ⏱️ For a change that wears off, use an Effect with a duration.
- 🛡️ **Remove Effects** doesn't end an Effect that an item or a trait gives.
- 🗑️ Deleting an Effect also removes every row that applies or removes it. A row that removes a tag stays.

## Scale a Skill with Stats
<!-- keywords: scaling, scale with stats, stronger with strength, damage formula, attack minus defense, armor, resist, heal percent, missing health, at least, at most, limit, rounding, test numbers, add a stat -->
<!-- route: worldEditorSkill.results -->

A stat change or an Effect's power can grow with stats. Firebolt can hit harder for a caster with more Mana, and less against high Armor.

1. On the **Results** tab, select the amount or the power in the sentence.
2. Pick a stat in **Add a stat…**.
3. Type how much of the stat counts, such as 0.5 for half of it.
4. Select the stat's name to change whose stat it is or which part it reads.

| Part | What it reads |
|---|---|
| **Value** | The stat now |
| **Max** | The stat's maximum |
| **Missing** | The maximum minus the value |
| **Percent Full** | How full the stat is, from 0 to 100 |

- ⬇️ Select **Lower** at the top to switch a stat change to **Raise**.
- ➕ Select **+** or **−** beside a stat to flip it. A plus always makes the result stronger, and a minus makes it weaker.
- 🧱 A result never goes below 0, so high Armor can't make an attack heal.
- 📏 Pick **At Least** or **At Most** in **Add a limit…** to hold the result in a range.
- 🔢 A stat change rounds to a whole number. Select **rounded** under the total to turn that off.
- 🎯 If a result uses the target's stats, each target gets its own number. A stat change on the user then lands once per target. An Effect on the user applies once, at the strongest result.
- ❓ A stat that the user or target doesn't have counts as 0.
- 🧪 The total shows the result at your stats' starting values. Select those numbers to try others. They're never saved.
- ↕️ The last line shows the weakest and the strongest result, and the stats that give them.

### Example: Attack Against Armor

A blow that starts at 20, grows with the user's Strength and shrinks with the target's Armor:

> On the target, modify Health by −(20 + 0.5 × user's Strength − 0.25 × target's Armor)

With 30 Strength against 40 Armor, the target loses 25 Health. Against no Armor, it loses 35.

> ⚠️ An Effect that scales with the stat its Skill costs may be too weak to renew. A second use has less of that stat, so its power is lower. **Refresh** and **Extend** refuse a lower power. Scale with that stat's **Max** instead.

## Scripts
<!-- keywords: skill scripts, when used, code on a skill, summon, teleport, spell code, on hit, on miss -->
<!-- route: worldEditorSkill.scripts -->

The **Scripts** tab runs code **When Used**, for a result no row can make, like a spell that calls an entity to you. It shows in Advanced mode.

- 🧑 `self` is the Skill. `owner` is whoever used it.
- 🎯 `args.targets` lists the entities the use was aimed at. `args.hit` is `false` on a miss, and the script runs then too.
- 🙋 `args.by` is `'player'` for a Skill used from the **Skills** tab, and `'story'` for one the story used.
- ⏱️ For a Skill the story used, the script runs after the turn's other changes and reads their result. For one used from the **Skills** tab, it runs before the AI writes.
- 🔁 For a Skill the story used, regenerating the turn's stats runs it again, with the same targets and outcome.
- ⏳ An **After the AI** script still reads a Skill the story used this turn as ready.
- ✏️ Renaming a Skill offers to update the scripts that read it as `skills.Mend`. Text such as `skill.name === "Mend"` stays as written.
- 📜 The World Editor's **Scripts** tab lists every Skill's scripts in its **Owners** view, and edits them there too. See [How to Review Every Script in One Place](ScriptsGuide#how-to-review-every-script-in-one-place).

To try a script, pick its user, its target and **Hit** or **Missed** under **Test Code**. The Test Bench's [Skills](Test-Bench#skills) tab runs it as part of a whole use.

The [Scripts Guide](Scripts-Reference#skills) lists what a script can read about Skills.

For a working example, open the bundled world **Reincarnated to Another World as a Cute Assault Drone** in the World Editor. Its **Cannon Shot** takes more Health on a hit while the drone's Firepower is high.

## Give a Skill to an Entity
<!-- keywords: teach skill, learn skill, entity has skill, npc ability, player skill, persona skill, unknown skill, remove skill from entity -->
<!-- route: worldEditorEntity.skills -->

1. Open the **Entities** tab and select the entity.
2. Open the entity's **Skills** tab.
3. Pick a Skill in **Add a Skill**.
4. Select **Save**.

- 🙋 The player has the Skills of the entity they play.
- 📚 An entity you save to your library leaves its list of Skills in the world. Give it Skills again in each world you add it to.
- 🔗 Updating a linked entity from your library doesn't change its Skills in the world.
- 📤 An entity you export to a file keeps its list of Skills, but the Skills stay in the world. In a world without them, each one shows as **Unknown Skill**, and you can remove it.

## Give a Skill with a Trait, an Item or an Effect
<!-- keywords: grant skill, class skill, weapon skill, wand spell, item gives skill, trait gives skill, effect gives skill, temporary skill, borrowed skill, while equipped -->

A Mage trait can give Fireball. A wand can give it only while it's equipped.

1. Open the trait, the item or the Effect.
2. On its **Modifiers** tab, select **Add a modifier…**. On an item, pick **While Equipped** or **While Owned** first.
3. Select **Add Skill**, then pick the Skill in the sentence.
4. Select **Save**.

| Source | The Skill lasts |
|---|---|
| 🧬 **Trait** | While the trait is active |
| ⚔️ **Item, While Equipped** | While the item is equipped |
| 🎒 **Item, While Owned** | While the owner has the item |
| ⏳ **Effect** | Until the Effect ends |

- 1️⃣ A Skill that comes from two places shows once. It stays until the last one ends.
- ⏱️ Losing a Skill and getting it back doesn't reset its cooldown.
- ⚡ An **Instant** Effect gives no Skill, because it ends at once.

The bundled world **Emberwatch** gives each class its Skills this way. To see a full setup, open it in the World Editor and read **How this world is built** in its readme.
