# How this was made

Gacaca Godwin directs and tests. Claude Code (an AI agent) researches, writes the code and tests it. This page is a log of what really happened, including what went wrong.

## Who decided what

| When | Who | Decision |
|---|---|---|
| 24 Dec | Godwin | Enter this hackathon next. Choose Corner Case from three game ideas. |
| 24 Dec | Claude | The rules, scoring, look and code of the first version. |
| 24 Dec | Godwin | Played version 1: "Feels good, continue." |
| 24 Dec | Claude | Version 2: names, daily board, the crowd's map, host settings, offline file. |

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

## What it cannot tell us

Simulated players show that the scoring rewards aim placement. They do not show that people improve. That needs real players over time.
