# Spec: Discord Bot Threads

Status: ready-for-agent
Spec session: discord-bot-threads — spec
Repo: FormamorphServer

Server work, plus the privacy page mirror on the landing site. Follows the closed Discord Help Bot and Discord Bot Images specs and uses their words (check, screen, pair, past answer, note, hand-off, operator). Q-numbers here are this spec's own. "HB-Q" names a ruling of the Discord Help Bot spec.

## Problem Statement

Morphie answers inline in #help. Several conversations mix in one channel, and her answers add clutter.

She also cannot tell well who is talking about what. A conversation is one player's messages with at most 10 minutes between them. The operator counts as part of it only when they use Discord's Reply or mention the player, so a plain message from the operator is invisible to her.

Her memory of answers has the same weakness. The operator's answer is saved only as one Reply to one question, so it must be typed as a single complete message. A Reply that only asks troubleshooting questions is saved as if it were the answer. The operator cannot see what she saved without a database query.

Players do not know that 👍 and 👎 do anything, and 👎 does nothing today.

## Solution

Morphie answers in a thread on the player's message. The thread is the conversation: everyone in it counts, with no Reply needed and no 10-minute gap.

Each answer carries 👍 and 👎 buttons, and her newest post carries **Mark solved**. When a thread is solved, she puts a ✅ on the question in #help and writes one clean question and answer from the whole thread. If the operator posted in the thread, she uses that answer from then on. If not, it is a draft that waits for the operator.

Each saved answer is one post in a private staff channel, with a ✅ and a ❌ button. The operator goes down the channel and presses one or the other.

Ratings are stored and shown to the operator. They change nothing by themselves, except that a 👎 from the asker brings in the operator.

## Rulings

From the grill (2026-12-12), as changed by the adversarial review the same day. The review showed that a player could publish a false answer alone, that a rejection did not last, and that one 👎 could hide an answer the operator wrote. The operator then ruled again on Q5, Q11, Q15, Q16, Q18, Q20, Q23, Q24, Q26 and Q27.

- **Q1 — Every post opens a thread.** An answer, a hand-off or an explicit decline to a message in #help goes in a thread on that message. A message that gets no post gets no thread.
- **Q2 — Others in a thread.** Morphie reads every member's posts as context. She answers the asker. She answers another member only when they mention her or Reply to one of her posts.
- **Q3 — After the operator posts.** She stays out of the thread until someone calls her: a mention of her, or a Reply to one of her posts. She gives one answer per call, then stays out again.
- **Q4 — One saved answer per thread.** The cheap model reads the whole thread and writes one question and one answer. Troubleshooting questions and chat stay out of it.
- **Q5 — A channel message from a player with a thread.** It is a new question and gets its own thread. The exception is a Reply to a message that belongs to an older thread: she answers in that thread and pings the player there.
- **Q6 — Threads opened by hand.** The same rules cover every thread in #help.
- **Q7 — Thread name.** The check returns a short title. An explicit message gets a fixed name.
- **Q8 — No ping.** Discord already notifies a player when the bot starts a thread on their message and posts in it, the same as for a reply (live test, 2026-12-12). Her posts never ping the asker, except for Q5's Reply, which opens no new thread.
- **Q9 — Solved.** The model judges whether the thread is solved. An answer from the operator with no later objection counts as solved, also when the asker never comes back. She shows it with her own ✅. The operator removes her ✅ to say she was wrong.
- **Q10 — When.** She judges after 24 quiet hours, or at once when someone forces it (Q16). New posts after that cause a new judgment, within the limits of Q15.
- **Q11 — What she may use without approval.** A saved answer from a thread the operator posted in is in use at once. One from any other thread is a draft, and she uses it only after the operator approves it. A thread without the operator makes a draft only after a 👍 or a forced solve from the operator or the asker.
- **Q12 — The staff channel.** Each saved answer is one post in a private staff channel. Discord shows private messages only as a response to a command or a button, so she cannot post one in the thread.
- **Q13 — Closing.** Threads auto-archive after 3 days. She never locks or closes one.
- **Q14 — Where the ✅ goes.** On the question message in #help. That message never archives, so the operator can always remove it.
- **Q15 — The operator's decision lasts.** Once the operator approved or rejected a saved answer, only an operator post in the thread, an operator action, or a change to a source post (Q18) changes it. New posts from players add a note to the staff post and nothing more.
- **Q16 — Who forces solved.** The operator and the asker. The asker can mark a thread solved, but cannot bring back an answer the operator rejected.
- **Q17 — The operator Replies in the channel.** A Reply to a question that has a thread counts as a post in that thread. With no thread, it makes a pair as it does today.
- **Q18 — Deletion and edits.** When a source post is deleted, or its author runs `/forget-me`, the saved answer and its staff post are deleted at once. She does not rewrite it. When a source post is edited, the saved text is dropped at once and written again. After an operator's edit it goes back to the state it had. After a player's edit it is a draft.
- **Q19 — Retention.** A saved answer that used an operator post and is in use has no end date. Every other one, drafts and rejected ones included, goes after 180 days. Players' posts go after 180 days.
- **Q20 — Acting in the staff channel.** Each staff post has a ✅ and a ❌ button, and links to its thread. ✅ approves a draft, or marks an answer already in use as reviewed. ❌ takes it out of use and removes her ✅ from the question. The post stays and shows the decision, so a wrong press can be undone with the other button.
- **Q21 — After a hand-off.** She answers the asker's next posts only if she now can. Otherwise she stays quiet. She pings the operator once per thread, unless someone calls her.
- **Q22 — Ratings are not solved marks.** 👍 means a good answer and 👎 a bad one. Neither marks the thread solved.
- **Q23 — What ratings change.** Nothing by themselves. They are stored with the saved answers and the guide section the rated answer used. The staff post of a saved answer shows the 👍 and 👎 of the answers that used it.
- **Q25 — The asker's 👎.** When the operator is not in the thread, she says that she missed and hands off, at most once per thread.
- **Q24, Q26, Q27 — Waiting for evidence.** Weighted scores, hiding a saved answer by its ratings, and the weekly list of weak guide pages are not in this release. See Out of Scope.

From the button prototype (2026-12-12), run in the testing channel with no model calls:

- **Q28 — Which posts carry buttons.** Every answer carries 👍 and 👎. Only her newest post in the thread carries Mark solved. A hand-off or decline carries Mark solved and no ratings.
- **Q29 — Someone else presses Mark solved.** Only they see a short note that the person who asked can do that. Nothing changes.
- **Q30 — Emoji.** Ratings come from buttons only. The operator's ✅ on a post and the removal of her ✅ still work. The asker uses the button. Staff posts use buttons (Q20), not reactions.
- **Q31 — The operator posts the fix.** No extra prompt. Mark solved stays on her newest post.
- **Button shape.** Plain message, no card. 👍 and 👎 show only the emoji and a count, with no count at zero. Mark solved has words, and turns green and reads "Solved" when the thread is solved.
- **Link shape.** The answer ends with one line: `📖 Read more: [section heading](<url>)`. The bot adds it; the model never writes a link.

From the follow-up round on `/ignore-me` (2026-12-12):

- **Q32 — Ignored players.** `/ignore-me` stops Morphie from replying to the player who runs it. The same command turns replies back on. Their posts are still logged, and a thread where the operator helps them can still become a saved answer. She keeps no note about them.
- **Q33 — Calls still work.** When an ignored player mentions her or Replies to one of her posts, she gives one answer. They stay ignored after it.
- **Q34 — No signal to the operator.** A question from an ignored player gets no check, no hand-off and no staff post.
- **Q35 — `/forget-me` keeps the ignore setting.** It deletes everything else, and its reply says that the setting stays.

These change the Discord Help Bot spec: HB-Q6 (inline replies), HB-Q13 and HB-Q42 (conversations), HB-Q22 (the bare link), HB-Q26 (the bot's part ends), and the 👍 parts of HB-Q19, HB-Q29 and HB-Q43. The rest stands.

## User Stories

1. As a player, I want Morphie's answer in a thread on my message, so that my problem has its own place.
2. As a player, I want to keep typing in the thread without using Reply, so that a follow-up hours later still counts.
3. As a player, I want to be told that my answer exists, so that I do not miss it in a thread.
4. As a player, I want at most one notification per thread, so that the bot does not spam me.
5. As a player, I want the thread named after my problem, so that I can find it again.
6. As a player who Replies in the main channel to my older question, I want the answer in that thread, so that my problem stays together.
7. As a player with a new question, I want a new thread every time, so that it is never taken for an old problem and left without an answer.
8. As a player, I want to see buttons for a good and a bad answer, so that I know I can rate it.
9. As a player, I want to change or take back my rating, so that a wrong press does no harm.
10. As a player, I want a Mark solved button, so that I can say that the fix worked.
11. As a player, I want to undo Mark solved, so that a problem that comes back is open again.
12. As a player whose answer was bad, I want a 👎 to bring in a person, so that I am not stuck.
13. As a player, I want a link that shows the section's name, so that I know what I will read.
14. As a player reading #help, I want a ✅ on solved questions, so that I can see which threads hold a fix.
15. As a player waiting after a hand-off, I want Morphie to answer if my new details are enough, so that I do not wait for nothing.
16. As a player who helps someone, I want Morphie not to answer my posts, so that she does not talk over me.
17. As a player who helps someone, I want Morphie to read my posts, so that my fix can help the next person.
18. As a player in someone else's thread, I want to call Morphie with a mention, so that I can still ask her.
19. As a player who pastes story text, I want the decline in a thread with a neutral name, so that the channel does not repeat what I pasted.
20. As a player, I want `/forget-me` and a deleted post to remove the saved answers that used my posts at once, so that my data leaves with me.
21. As a player, I want the privacy policy to say what is kept from threads, so that I can decide before I post.
22. As the operator, I want #help to hold questions and not whole conversations, so that I can scan it.
23. As the operator, I want my plain messages in a thread to count, so that I can answer in several short messages.
24. As the operator, I want Morphie to stay out once I post, so that she does not contradict me.
25. As the operator, I want to call her back with a mention, so that I can leave a thread to her.
26. As the operator, I want her to save the fix and not my troubleshooting questions, so that later players get an answer.
27. As the operator, I want a ✅ when she thinks a thread is solved, so that I can see her judgment.
28. As the operator, I want to remove her ✅, so that she stops using a wrong answer.
29. As the operator, I want a correction or an edit in the thread to rewrite what she saved, so that I fix it where I talk.
30. As the operator, I want each saved answer in a private channel, so that I can check it with no noise for players.
31. As the operator, I want a ✅ and a ❌ button on each staff post, so that I can go through them fast.
32. As the operator, I want one hand-off ping per thread, so that a worried player does not ping me five times.
33. As the operator, I want my decision on a saved answer to last, so that a later post from a player does not undo it.
34. As the operator, I want answers from threads I was not in to wait for me, so that a player cannot teach her something false.
35. As the operator, I want to see how players rated the answers that used a saved answer, so that I know which ones to look at again.
36. As the operator, I want my own fixes used without an extra press, so that she learns from the ones I forget to review.
37. As the operator, I want threads I open myself to follow the same rules, so that there is one rule to remember.
38. As the operator, I want my Reply in the main channel to count for that question's thread, so that old habits still work.
39. As the operator, I want the answers saved so far to stay, so that nothing is lost at the change.
40. As the operator, I want an inline answer when a thread cannot open, so that a permission error never silences her.
41. As the operator, I want summaries to count toward the daily ceiling, so that threads cannot push spend past it.
42. As the operator, I want buttons to work after a restart, so that a deploy does not break old answers.
43. As the operator, I want the staff channel id as a server setting, so that I can move it without a deploy.
44. As a player who wants only human help, I want a command that stops Morphie from replying to me, so that I can still post in #help.
45. As an ignored player, I want the same command to turn her back on, so that I have one thing to remember.
46. As an ignored player, I want the command's reply to say whether she now replies to me, so that I know the state.
47. As an ignored player, I want to ask her once with a mention, so that I do not have to change the setting for one question.
48. As an ignored player, I want `/forget-me` to keep me ignored, so that deleting my data does not bring her back.
49. As the operator, I want no check spent on an ignored player's posts, so that they cost nothing unless a saved answer needs them.
50. As the operator, I want to undo a wrong press on a staff post, so that I can go through them without care.
51. As the operator, I want the Mark solved button to cost nothing when nothing changed, so that a player cannot run up spend with it.
52. As a player who edits a private detail out of my post, I want it to leave the saved answer too, so that the edit counts.

## Implementation Decisions

### Threads and who she answers

- **Thread identity.** A thread started on a message has that message's id (Discord's rule). The question's log row and its thread therefore need no lookup.
- **Opening.** The core returns a new action that opens a thread on a message, with a name, followed by the reply inside it. If the message already has a thread, she posts in it. Auto-archive is 4320 minutes.
- **Failure.** If the thread cannot open, she replies inline, as today, and logs the error. That answer has the rating buttons and no Mark solved. A 👍 on it from the player or the operator makes a bot pair, as today.
- **The asker.** The author of the message the thread was started on. For a thread with no such message, its creator. A thread the operator started on their own message, or with no message, has no asker, and she answers there only when called.
- **Thread conversation.** It holds the question, every post in the thread, and channel messages that belong to it (Q5, Q17). It has no time limit. The answer model gets the question plus the newest posts, up to 20, each labeled as the asker, another member, the operator, or Morphie.
- **Held.** A thread is held from the operator's first post in it. It is derived from rows, so it survives a restart.
- **A called answer** goes through the same check, and counts toward the limits of the member who called.
- **One at a time.** One player's channel messages are handled in order. A message the player sends before her first post in the new thread belongs to that thread, so a question sent as two messages does not open two threads. No model decides this.
- **Archive state** comes from Discord's thread events and is stored with the thread. She never reopens an archived thread only to edit or react in it.
- **A deleted thread** arrives as its own event. It counts as the deletion of every logged post in it.
- **In the channel**, the current conversation rule stays for conversations that have no thread: the operator's Reply to or mention of a player still keeps her out, and old inline answers can still be replied to.

### Ignored players

- `/ignore-me` is open to every member and registered beside `/forget-me`. It toggles, and replies privately with the new state. It works while the bot is paused.
- The setting is one row per ignored player: the Discord id and the time. Turning replies back on deletes the row. It has no end date, and `/forget-me` leaves it.
- It is tested before the check, the image read and the limits, in the channel and in threads. It also covers threads she is already in.
- A called answer (Q33) follows every normal rule: it opens a thread in the channel, counts toward the limits, and can hand off. A press on one of her buttons is the player's own act, so it works as for anyone.
- Turning it on deletes the player's note, and none is written while it is on.
- It concerns only replies to that player. She still answers other members in a thread the ignored player started, when they call her.

### The check

- The check's output gains `title`: a short name for the problem, at most 60 characters, with no names, links or mentions. An empty or unusable title falls back to a fixed name.
- After a hand-off, a hand-off verdict on an uncalled post is silence (Q21).

### Screening

- No player text reaches the answer model or a summary unless a check read it as clean. Posts that got no check (other members' posts, and posts in a held thread) are checked when they are first needed. Explicit and failed ones stay out.
- A summary reads the transcriptions of images. An image with none is read first, with the gates of a pair-time read.

### Buttons

- Each button's id holds only its action. The message it sits on says the rest, so buttons work after a restart.
- A press is a new core event with the message, the member and the action. It must be acknowledged within Discord's 3 seconds, so the button row updates first and any model call runs after.
- Pressing your own rating again takes it back. Pressing the other one moves it. A rating is stored per answer, not per message part. An answer in several parts carries its buttons on the last part.
- Mark solved is a toggle for the asker and the operator. A second press reopens the thread.
- When she posts again in a thread, Mark solved moves to the new post.
- An edit event for one of her own posts is ignored, so a button update never touches the logged answer.
- The button row, from the prototype (`style` 2 is gray, 3 is green):

  ```js
  row(
    button('up', '👍', up > 0 ? String(up) : ''),
    button('down', '👎', down > 0 ? String(down) : ''),
    button('solved', '✅', solved ? 'Solved' : 'Mark solved', solved ? 3 : 2)
  )
  ```

### Solved and saved answers

- **Judging.** The bot's hourly run takes each thread whose last post is at least 24 hours old and has posts that no judgment covered. It judges a thread that the operator posted in, or that has a 👍 from the asker or the operator on one of its answers (Q11). A 👍 that arrives after the last judgment makes the thread due again.
- **Forcing.** Mark solved by the asker or the operator, or the operator's ✅ on the question or any post in the thread, sets her ✅ at once and skips the judgment of solved.
- **The summary call.** The check model gets the question and the newest 100 posts, labeled and numbered. It returns `{ solved, question, answer, sources }`, where `sources` are the numbers of the posts it used. The operator's word is final in it. The text holds no member names. Usage is recorded as kind `note`, so the kind list does not change.
- **States.** A saved answer is one of three. Only the first is searchable.

  | State | How it gets there |
  | --- | --- |
  | In use | The thread has an operator post, or the operator pressed ✅ |
  | Draft | The thread has no operator post, or a player edited a source post |
  | Rejected | The operator pressed ❌, removed her ✅, or pressed Mark solved again |

  A mark beside the state says whether the operator decided it. An operator decision is final for players (Q15).
- **New posts, no decision yet.** The next judgment writes the answer again. If it says unsolved, her ✅ goes and the answer becomes a draft. It is never deleted for that.
- **New posts after a decision.** From a player, they add "New posts since your decision" to the staff post, with no model call. From the operator, they cause a new judgment, and the result is in use.
- **The asker reopens.** A second press of Mark solved removes her ✅. An answer with no operator decision becomes a draft. One with a decision stays as it is.
- **No new posts, no call.** Marking solved again with nothing new restores the state from before. A thread gets at most one summary call an hour; a later force waits for the hourly run.
- **Her own ✅.** Discord does not say who removed a reaction. The core records the new state before it removes its own ✅, and ignores the event that follows.
- **A forced solve with no usable answer** gets the ✅ and saves nothing.
- **Gates.** A summary runs under the pause, price and ceiling gates of a check. A gated or failed one waits for the next hourly run.
- **Threads with no message in #help.** The ✅ goes on the thread's first post, or nowhere if the thread is archived.

### Search and ratings

- Search covers pairs and saved answers in use together, with the same threshold and limits. Existing pairs stay as they are. In a thread, neither an operator post nor a 👍 makes a pair; the saved answer replaces both.
- The answer's output gains the ids of the pairs and saved answers it used. Ids it was not given are dropped. The bot stores them, and the guide section it linked, with the answer. This is the record that later rating features need.
- **The asker's 👎** (Q25) posts one fixed line with the operator's mention, if the thread has had no hand-off and the operator is not in it. It counts as the thread's one hand-off.

### Staff channel

- A new setting field holds the channel id, or null. With null, nothing is posted there, drafts cannot be approved, and everything else works. The validator accepts stored values from before the field existed.
- A staff post holds the state, the question, the answer, a link to the thread, and the ratings line when there is one. It pings nobody.
- It has two emoji-only buttons, ✅ and ❌. The button of the operator's current decision is green for ✅ and red for ❌, and the other stays gray. Only the operator's press counts. Anyone else sees a short private note.
- The post is edited when its answer changes, and deleted when its answer is deleted. A delete or edit that fails is stored and tried again in the hourly run.

### Storage, deletion and retention

- New tables: ignored players, threads (asker, title, hand-off mark, solved state, archive state, how far it was judged), saved answers (thread, texts, vectors, state, whether the operator decided it, staff post id, whether an operator post was used), their sources (message id, channel id and author id), what each answer used, and staff posts still to delete.
- The #help log gains a nullable thread id for a channel message that belongs to a thread. The existing reactions table stores ratings, one per member and answer.
- It is a schema change, so the API and the bot deploy together.
- **Deletion (Q18)** deletes the stored text, its vectors and its sources in the same transaction as the post's own rows. It needs no model, so it also works while the bot is paused or over the ceiling. The thread can be saved again only after a new operator post or a forced solve. If the operator had rejected the answer, the thread keeps that decision, and the asker's forced solve saves nothing.
- **Edits (Q18)** clear the stored text in the same way and show "Being rewritten" on the staff post. The hourly run writes the new text.
- **Finding the sources.** A delete or edit is matched against the sources by message id, also when the log row has expired. After a fresh connect, the bot fetches each source whose log row is gone, and treats a missing one as deleted.
- `/forget-me` also clears the player as asker and the title of their threads in our table, and deletes their ratings. The threads in Discord stay.
- The sources keep a contributor's Discord id for as long as the saved answer exists. Without it, `/forget-me` could not find the answer after 180 days.
- Thread rows go 180 days after their last post.
- **Expired saved answers** are removed by the bot's own hourly run, not by the API's sweep, because only the bot can delete their staff posts.

### Copy and policy

- The answer prompt says she answers in a thread, names the labels of the people in it, and tells her to answer the newest message.
- New fixed texts: the fallback thread name, the Q25 hand-off line, the Q29 note, the note for someone else's press on a staff post, and the two `/ignore-me` replies. The `/forget-me` reply gains a line for an ignored player. They are in Morphie's voice, like the current two.
- The privacy policy's Discord section covers: answers saved from threads and their retention, the copy in the private staff channel, the contributor id, ratings by button, what a deleted or edited post and `/forget-me` do to a saved answer, and `/ignore-me`: what it stops, that posts are still logged and can be used, and that the setting stays after `/forget-me`. It is published before the deploy, without re-accept. The spec session mirrors the landing site's page.
- The pinned note says that answers come in a thread, and names the buttons and `/ignore-me`.

## Testing Decisions

- A good test drives the bot core with a Discord event and reads what leaves it: the actions, the model requests and the stored rows. It never asserts an internal helper.
- **No new seam.** Tests use the three that exist:
  - **The bot core** with the fake models, for every rule above.
  - **`perform` with a fake Discord port**, for opening a thread, the inline fallback, moving Mark solved, the ✅, and the staff posts.
  - **The event mapping**, for button presses, a thread's creator, the message a thread was started on, and the archive and delete events of a thread.
- Core tests cover at least:
  - **Threads:** each post type opens one and silence opens none; another member is read and not answered; a call by mention and by Reply; one answer per call in a held thread; a new channel question from a player whose older thread is held still gets an answer; a Reply to an older question; a question sent as two messages; the hand-off ping once; a deleted thread.
  - **Ratings:** rating, switching and taking back; the asker's 👎 with and without the operator; a 👎 that leaves a saved answer in use.
  - **Solved:** Mark solved by the asker, the operator and another member; pressing it many times makes one call; judging at 24 hours and not before; an operator's fix with no reply from the asker; a late 👍; her ✅ removed by someone and by herself.
  - **Saved answers:** a player alone cannot get one into use; one from a thread with the operator is in use at once; approve, reject and undo; another member's press on a staff post; a player's "thanks" after a rejection and "doesn't work" after an approval change nothing; an operator post after a rejection writes a new one.
  - **Deletion:** a deleted source, an edit by the operator and by a player, and `/forget-me`, each before and after the log rows expire, while paused, and with a failed staff delete; retention of each state.
  - **The rest:** pause and ceiling; an ignored player's post, call, toggle, note and `/forget-me`; a restart between each step.
- Time-based tests move the injected clock. They never shorten the rule.
- Each guard is proven to bite: bring back the old behavior and watch the test fail.
- Prior art: the suites for the bot's core, conversations, memory, pair images and events.
- **Live checks** in the testing channel, with no model calls where possible: her permissions in #help; the ✅ and its removal by the operator; the staff buttons; whether a button press works in an archived thread; and whether Discord adds its own "started a thread" message to the channel when another message came first. If a press fails in an archived thread, a late press needs a post in the thread first, and that becomes a known limit.

## Out of Scope

- Turning #help into a forum channel.
- Locking threads, closing them, or deleting them.
- Moving old inline conversations into threads.
- A command or a direct message that shows what she saved.
- Editing a saved answer's text by hand. A post in the thread corrects it.
- Changing the per-player limits, the ceiling, or the player note.
- Waiting for evidence, each a later spec:
  - **Matching a channel message to an older thread by its meaning:** after several real cases of players who continue in #help without a Reply.
  - **Ranking or hiding saved answers by their ratings, and weighted votes:** after about 30 saved answers and real 👎 data.
  - **A weekly list of weak guide pages:** when there are enough 👎 in a week to need one. Until then, a query on the stored records answers it.

## Further Notes

- **Permissions.** On 2026-12-12, Morphie could view, send, react, open public threads and send in threads in the testing channel and the staff channel. #help itself was not checked. She does not need Manage Messages; only the operator removes her ✅.
- **Archived threads.** Discord allows no new reactions and no edits in an archived thread. The ✅ on the question is outside the thread, so it still works. If it is removed after the thread archived, the green Solved button stays until she next posts there.
- **Known limit.** A ✅ changed while the bot is offline is not seen. The operator can still reject with the staff ❌.
- **Adversarial review (2026-12-12).** An independent agent reviewed the first version of this spec against the code and Discord's docs. Its ten findings are folded in above.
- **Source for Discord's behavior:** its developer docs on threads, messages and permissions, read 2026-12-12. They do not say who is notified when a thread starts; the live test settled that (Q8).
- The prototype is throwaway and not in either repo.
