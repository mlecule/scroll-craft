# Novice acceptance test (for the owner to run with a real person)

**Status: not yet done (rc.4 prepared this session; no person has run it). This is the one release gate that automation cannot satisfy and it has NOT been waived.** Everything in `RELEASE-READINESS-1.0.0-rc.4.md` and `-rc.3.md` that is called "automated" or "developer walkthrough" proves the path works; it does not prove a person can find it. The stable release stays on hold until at least three of these sessions are recorded below.

## Who to ask

Someone who uses WordPress a little (edits a page, has never made a scroll animation) and has **not** seen Scroll Craft, this repository or this document. Ideally a colleague outside the project. Three people is the minimum worth drawing conclusions from; five is better.

## Before the session (5 minutes, you)

1. Use a throwaway copy of the site: the shared Plugin Lab, or any test site. Never a live site.
2. Install the rc.4 ZIP (`dist/release/`, checksums in `docs/RELEASE-READINESS-1.0.0-rc.4.md`) and activate it. Do not open any Scroll Craft screen.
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
| 3 | "Put it on the page called Test page, using Elementor, and look at the page as a visitor would." | Visible on the live page | 1 min for the insert step (up to 5 in total the first time). A scene made from a template has two routes (the widget, or the shortcode in Elementor's Shortcode widget); a scene made with free placement only has the shortcode route, which the Use this scene panel explains | | | |
| 3b | "Before you publish, find out what it looks like on a phone." | They use the Mobile preview button | 1 min | | | |
| 4 | "Now make a different one from scratch: a big number that counts up, with a sentence under it." | A working custom scene, started from the blank scene | 10 min | | | |
| 4b | "Move the sentence to the bottom left of the screen and make the number bigger." (new in rc.4; do not tell them about Advanced) | They find a way to move and resize a piece, in Beginner (Where on the screen) or Advanced (drag in the preview) | 3 min | | | |
| 5 | "Imagine you opened this tomorrow and could not remember how. Where would you look for help?" | They find Learn or the help button | 1 min | | | |
| 6 | "You pressed something by mistake and lost a sentence. How would you get it back?" | Undo / Ctrl+Z | 1 min | | | |

Targets are the ones in the brief: understand in 30 s, first animation in 2 min, customise a template in 5 min, insert into Elementor in 1 min (after they have a published scene), custom animation in 10 min.

## What to measure (rc.4), for every person

Write these down for each task, not only for the whole session. They are the numbers the release decision uses.

| Measure | How |
|---|---|
| **Time to start** | Seconds from the first screen to the Studio open on a scene they chose |
| **Preview and select** | Did they open a preview before choosing? Did they select a piece (click it in the preview or in the list) without being told? |
| **Customise** | Did they change words, pace and position unaided? Which control did they use? |
| **Publish** | Did they understand that a draft is not visible and publish it themselves? Where did the page show it? |
| **Time** | Per task, with a timer |
| **Errors** | Count of wrong turns: a wrong menu, a button that did something unexpected, an Undo after a mistake, any message they did not understand. Write what it was |
| **Assistance** | For each task: **none**, **hint** (you said "what would you try?"), or **told** (you had to say where to click). Anything other than "none" on tasks 0 to 3 is a finding |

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

| Date | Observer | Participant (initials, WordPress experience) | Tasks done unaided (0 to 6) | Time to start | Total time to task 3 | Errors | Assistance (none / hint / told, per task) | Biggest problem | Decision |
|---|---|---|---|---|---|---|---|---|---|
| | | | | | | | | | |
| | | | | | | | | | |
| | | | | | | | | | |

Send the filled sheet (or photos of it) back and the readiness report will be updated from it. What the developer walkthrough recorded is in `RELEASE-READINESS-1.0.0-rc.4.md` and `-rc.3.md`, labelled as such: **automated and developer walkthroughs are never human usability validation.** Experienced designers are covered separately by `ADVANCED-ACCEPTANCE-TEST.md`.
