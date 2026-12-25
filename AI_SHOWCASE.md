# How this was made

Gacaca Godwin directs and tests. Claude Code (an AI agent) researches, writes the code and tests it. This page is a log of what really happened, including what went wrong.

## Who decided what

| When | Who | Decision |
|---|---|---|
| 24 Dec | Godwin | Enter this hackathon next. Choose Corner Case from three game ideas. |
| 24 Dec | Claude | The rules, scoring, look and code of the first version. |
| 24 Dec | Godwin | Played version 1: "Feels good, continue." |
| 24 Dec | Claude | Version 2: names, daily board, the crowd's map, host settings, offline file. |
| 25 Dec | Claude | Which WebStorm checks to add, and which two to switch off. |
| 25 Dec | Godwin | Played version 2: "It's good, just publish it now." No changes asked for. |

## The loop

1. Claude writes the rules with no screen code, so they can be tested thousands of times faster than a person can play.
2. Simulated players answer design questions with numbers.
3. A script visits the booth in a real browser: plays, leaves, signs a name, reloads.
4. Virtual Android and iPhone phones play a round by finger.
5. Godwin plays it and says what is wrong. That goes to the top of the list.

## What testing changed

- **The first scoring trained the wrong thing.** Slow players with good aim placement beat fast players without it on only 43 of 60 courses. After the points for placement were raised, it was 59 of 60.
- **One course in sixty was unfair.** A pillar could hide a bug from the player's view when it stepped out. Every bug is now checked for a clear view before the course is used.
- **Two screens were too slow.** With the crowd's window open, a small laptop fell to 30 frames a second. The far city no longer casts shadows, the clouds are simpler, and a slow computer gets fewer pixels instead of fewer frames. The next run measured 56.
- **The last player's name stayed in the hidden name box.** The visit script found it.
- **The title and a five-digit score ran off a phone's screen.** The finger test found the score. Looking at the picture found the title, and now the test checks both.
- **An Android phone was told to use a mouse.** The virtual iPhone passed all ten steps. The virtual Android phone reported a precise pointer as well as a finger, as some phones with a pen do, and got the wrong instructions. The game now starts from the kind of device and then believes the hand that is really used.
- **A blank picture was not our bug, and we checked.** The virtual Android phone's screenshots showed no city. A test page with one plain red square came out blank there too, so that emulator can't show any canvas. The phone test now reads the drawn picture straight from the graphics chip, and the city is there.

## What WebStorm changed

WebStorm 2026.3.2 checks the whole project from the command line, with its window closed:

```
inspect.bat <project> .idea/inspectionProfiles/Project_Default.xml <output folder> -v2 -format json
```

- **It holds the game to its promise.** Everyone who plays on the same day must get the same course. So the project has five checks of its own, written as WebStorm code patterns: code in `src/core` may not use random numbers, read a clock or touch the page. We planted five violations and one harmless look-alike. It caught the five and left the sixth alone.
- **The first real run of those checks found one.** `dayOf()` in `board.ts` read today's date by itself. The date is now passed in.
- **Its own inspections led to tidier code:** one unused import, five fields that should never change after they are set, and one wordy comment.
- **Two inspections are switched off, with the reason written beside them.** One takes our `$` helper for jQuery. The other needs the internet to check GitHub Actions.

What went wrong: with its window open, WebStorm used up the memory of a laptop with 8 GB, so we run its checks without the window. Our first version of the custom checks was a Kotlin script. WebStorm found it but could not run it, because it has no Kotlin scripting engine.

## What it cannot tell us

Simulated players show that the scoring rewards aim placement. They do not show that people improve. That needs real players over time.
