# Novice acceptance test (for the owner to run with a real person)

**Status: not yet done. This is the one release gate that automation cannot satisfy.** Everything in `RELEASE-READINESS-1.0.0-rc.3.md` that is called "automated" or "developer walkthrough" proves the path works; it does not prove a person can find it. The stable release stays on hold until at least three of these sessions are recorded below.

## Who to ask

Someone who uses WordPress a little (edits a page, has never made a scroll animation) and has **not** seen Scroll Craft, this repository or this document. Ideally a colleague outside the project. Three people is the minimum worth drawing conclusions from; five is better.

## Before the session (5 minutes, you)

1. Use a throwaway copy of the site: the shared Plugin Lab, or any test site. Never a live site.
2. Install the rc.3 ZIP (`dist/release/`, checksums in `docs/RELEASE-READINESS-1.0.0-rc.3.md`) and activate it. Do not open any Scroll Craft screen.
3. Make sure Elementor (free) is active and there is a blank page called "Test page".
4. Have a clock or phone timer, and this sheet. Screen recording is useful if the person agrees.

## Rules for you, the observer

- **Say nothing helpful.** Read the tasks aloud exactly as written. If they ask "what do I click?", answer "what would you try?".
- Do not point, hint, or describe the screen. If they are stuck for more than 2 minutes, write down where, say "let's move on", and note that you did.
- Write down what they say out loud, especially confusion, and the first thing they click for each task.
- A task is **done** only when *they* say they are finished and the result is visible on the screen.

## Tasks (read one at a time)

| # | Say this | Target | Time | Done? | First click | Where they hesitated or got lost |
|---|---|---|---|---|---|---|
| 0 | "You have just installed a plugin called Scroll Craft. Tell me what you think it does, from what is on screen." (stop them after 30 seconds) | They say something close to "makes things move as you scroll" | 30 s | | | |
| 1 | "Make your first animation." | An animation is on screen that they made | 2 min | | | |
| 2 | "Change it so it says something about your own work or hobby, and make it appear more slowly." | Words changed; pace changed | 5 min | | | |
| 3 | "Put it on the page called Test page, using Elementor, and look at the page as a visitor would." | Visible on the live page | 1 min for the insert step (up to 5 in total the first time) | | | |
| 4 | "Now make a different one from scratch: a big number that counts up, with a sentence under it." | A working custom scene | 10 min | | | |
| 5 | "Imagine you opened this tomorrow and could not remember how. Where would you look for help?" | They find Learn or the help button | 1 min | | | |
| 6 | "You pressed something by mistake and lost a sentence. How would you get it back?" | Undo / Ctrl+Z | 1 min | | | |

Targets are the ones in the brief: understand in 30 s, first animation in 2 min, customise a template in 5 min, insert into Elementor in 1 min (after they have a published scene), custom animation in 10 min.

## After each task, ask (1 to 5)

- "How easy was that?" (1 very hard, 5 very easy)
- "Was anything confusing or worded oddly?"

## After the session, ask

1. What was the best thing? What was the most frustrating?
2. Which words did you not understand?
3. Would you use this on your own site? What would stop you?

## Pass criteria

The stable release should go ahead only if, across the sessions:

- every person completes tasks 0, 1, 2 and 3 **without help**, and at least two of three complete task 4;
- no person is stuck for more than 2 minutes on the same screen twice;
- the average "how easy" score is 4 or more for tasks 1 to 3;
- nobody finishes thinking the plugin does something it does not (for example that publishing is automatic, or that an unpublished scene shows on the site).

Time targets that are missed by a little are a note, not a failure. A person who cannot find the way to start is a failure, however fast the rest is.

## Record sheet

| Date | Observer | Participant (initials, WordPress experience) | Tasks done unaided (0 to 6) | Total time to task 3 | Biggest problem | Decision |
|---|---|---|---|---|---|---|
| | | | | | | |
| | | | | | | |
| | | | | | | |

Send the filled sheet (or photos of it) back and the readiness report will be updated from it. What the developer walkthrough recorded is in `RELEASE-READINESS-1.0.0-rc.3.md`, labelled as such.
