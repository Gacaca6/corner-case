# Corner Case

**A 45-second booth game that trains where you aim before the enemy shows.** The game walks you through a white city in the sky. Bugs step out from doors, pillars and turns. You only aim and click.

**[Play it now](https://gacaca6.github.io/corner-case/)** in Chrome or Edge, or [download the single offline file](https://github.com/Gacaca6/corner-case/releases/latest/download/corner-case.html).

![Title screen](pictures/title.jpg)

Aim trainers usually test how fast you react to a target you can already see. In a tactical shooter, much of the work is done earlier: your aim is already on the corner when someone steps out. Corner Case measures that moment. When a bug first becomes visible, before you could possibly react, the game records how far away your aim was.

![Result screen](pictures/end.jpg)

## At a booth

- **One round takes about 46 seconds.** Nothing needs explaining: two short lines and a Play button.
- **The queue plays too.** The second screen shows the course from above, with the bugs the player cannot see yet.
- **You race a person.** The yellow ring is the aim of today's best player on the same course.
- **It looks after itself.** It pauses if the player leaves the window, resets when someone walks away, starts a new contest every day, and keeps its scores after a restart.
- **It needs no internet, server or account.** The build is one HTML file under 1 MB. Copy it to a USB stick and open it in Chrome or Edge.

![Second screen](pictures/crowd.jpg)

### Setting up

1. Open the downloaded `corner-case.html` on the player's computer.
2. Click **Second screen**, drag that window to the other display, and press F11 on it.
3. Click **Full screen** on the player's window. This also hides the setup links.
4. **F2** opens the host settings: mouse speed, sound, remove a name, start a new contest, save the scores as a file.

Players can press `[` and `]` during a round to change the mouse speed. It goes back to normal for the next person.

## Scoring

| | Points |
|---|---|
| Hitting a bug | 100 |
| Hitting it quickly | up to 450 |
| Aiming close to where it appeared, before it appeared | up to 450 |
| A missed shot | -50 |

**Does it reward the right thing?** We tested it with simulated players on 60 courses. A slow player (0.36 s reaction) who aims at corners beat a fast player (0.20 s) who does not in 59 of 60. These are simulations, not measurements of people, and the game does not claim to raise anyone's rank.

## Run it from source

```
npm install
npm run dev      # http://localhost:8130
npm test         # rules, courses, scores and simulated players
npm run build    # dist/index.html, the single offline file
npm run booth    # after a build: a visitor's whole visit in real Chrome (set CHROME to its path if it is not found)
```

`src/core` holds the rules and has no screen code, so the same course and the same hand movements always give the same score. `tools/booth.mjs` plays a visitor's whole visit in a real browser, and `tools/soak.mjs` plays hundreds of rounds and watches memory.

Open the folder in WebStorm to get run buttons for all of these. The project also brings five WebStorm checks of its own, which keep chance, clocks and the page out of the rules. [How this was made](AI_SHOWCASE.md) says what they caught.

## Licence

[MIT](LICENSE). Made for the Cloud9 x JetBrains hackathon, and not an official product of either.
