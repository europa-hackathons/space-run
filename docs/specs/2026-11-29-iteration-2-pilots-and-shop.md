# Space Run, iteration 2: pilots, ships and the shop

Date: 2026-11-29
Source: Granola meeting notes "Spaceship game design: character selection and ship customization", https://notes.granola.ai/t/4aa5e9b2-6a7e-4a93-9dcf-3c7f1dcd2e73-008umkv4
Status: approved 2026-11-29; concept art approved the same day

Items marked (notes) come from the meeting notes. Items marked (Anton) are answers from the interview on 2026-11-29. Items marked (call) are decisions made while writing this spec and are open to correction.

## 1. Intent

Give players something to choose and something to earn. A player picks a pilot, flies that pilot's ship, earns points, and spends them in a shop on parts that upgrade the ship. Everything must work with the hand-tracking camera controls that the kids use at the winter party.

## 2. Scope

### In scope

- Choose one of 3 pilot characters, futuristic space theme (notes). All three are robots (Anton)
- Each pilot has their own ship, so 2 new ships are added to the existing one (notes)
- The 3 pilot and ship pairs look different but play the same (Anton)
- Earn points and spend them on ship parts (notes)
- Parts are gameplay upgrades, each with a visible 3D part on the ship (Anton)
- Four parts: twin lasers, shield, rapid fire, extra life (Anton)
- A Shop button on the results screen after every round, not only after dying (notes, widened by Anton)
- Buying with a hand-controlled dot: hover to select, then a confirmation "Are you sure you want to buy it?" with Yes and No (notes)
- Pilot select and shop also work with mouse, touch and keyboard (Anton)
- The pilot is shown in 3D on the select screen and as a small portrait in the HUD during play (Anton)
- Points and parts last until a "New player" button is pressed (Anton)
- English and Swedish text for everything new (call, the game is already bilingual)

### Out of scope

- Speeding the ship up or slowing it down (notes: dropped, too hard to combine with the camera controls)
- More than 3 characters (notes: 12 may be revisited later)
- Pilots or ships with different stats (Anton)
- Opening the shop from a pause menu (notes: replaced by the results screen button)
- The pilot visible inside the cockpit during flight (Anton)
- Removing or switching off a part after buying it (call)

### Anti-goals

- No kid should be stuck with a worse pilot. The choice is about identity, not power.
- The shop must not need precise hand movements. A six year old has to be able to buy something.

## 3. Game flow

```
Start screen ──► Pilot select ──► Round (90 s) ──► Results ──► Play again ──► Round
     ▲                                               │
     │                                               ▼
 New player                                        Shop ──► back to Results
```

- **Start screen:** as today, plus a "New player" button that clears points and parts (after a confirmation).
- **Pilot select:** shown once per player, after the start screen. Three pilots stand next to their ships. Choosing one starts the round. The choice is kept until "New player", so "Play again" goes straight into the next round (call).
- **Results:** shows the score, the points earned this round and the points balance, with "Play again", "Shop" and "Change pilot" (call).
- **Shop:** four part cards with name, effect, price and state (buy, not enough points, owned), plus the points balance and a "Back" button.

## 4. Pilots and ships

All three pilots are robots (Anton, 2026-11-29, replacing an earlier proposal of a human, a robot and an alien). Concept art for them, the two new ships and the four parts is in the ChatGPT asset thread.

| Pilot | Who | Ship |
|---|---|---|
| Nova | A taller, slim robot in gunmetal and black armour with red accents and a glowing blue visor band | The existing dark fighter with red accents and blue lights |
| Bolt | A small, chunky yellow and dark grey robot with a round head and one big blue eye lens | A chunky yellow and dark grey ship with industrial panels and orange lights |
| Zuri | A short, rounded white and teal robot with two cyan eyes and two antennae | A smooth, rounded white and teal ship with cyan lights |

- Names are placeholders.
- Colours are chosen to stay clearly apart from the enemy aliens, which are dark purple with green lights.
- All three ships use the same hit radius, speed and lives.
- Each ship has four named mount points where parts attach: left wing, right wing, nose and top.
- Parts take the colours of the ship they are fitted to (Anton): Nova's are gunmetal and black with red accents and blue glow, Bolt's are yellow and dark grey with orange glow, Zuri's are white and teal with cyan glow. Each part is modelled once with separate body, accent and glow materials, and the game recolours those per ship (call).

## 5. Points and the shop

- **Earning:** the round score is added to the player's points balance when the round ends (call). A typical round scores about 1,500 to 3,000.
- **Persistence:** pilot, points and owned parts are kept in the browser until "New player" is pressed (Anton).
- **Parts stay on:** a bought part is fitted permanently for that player and applies to whichever pilot they fly (call).

| Part | Visible on the ship | Effect | Price (call) |
|---|---|---|---|
| Rapid fire | Longer cannon on the nose | Fires about twice as fast (cooldown 0.25 s to 0.13 s) | 1,500 |
| Shield | Generator on top, with a faint bubble while it is charged | Absorbs the first hit of each round | 2,000 |
| Twin lasers | A cannon on each wing | Two shots side by side instead of one | 2,500 |
| Extra life | Armour plates on the hull | Start each round with 4 lives instead of 3 | 3,000 |

Prices are set so that a first round usually buys one part. All numbers go in `src/config.ts`.

## 6. Hand-controlled menus (camera mode)

- A glowing dot follows the player's hand on the pilot select, results and shop screens (notes).
- The dot follows a raised wrist, using the body tracking the game already has. No extra tracking model is needed (call).
- Each hand has its own reach area, from the middle of the chest to about an arm's length outside that shoulder, which maps to the whole screen (call).
- **Hover to choose:** holding the dot over a button or card fills a ring around the dot. After about 1 second it counts as a press (call). Moving clearly away cancels.
- **Buying:** pressing a part opens "Do you want to buy <part name>?" with large Yes and No buttons, chosen the same way (notes; the part name was added by Anton on 2026-11-29 so players know what they are buying).
- Buttons and cards are large and well separated.
- Rounds start from a Start button pressed with the hand dot. The earlier "both hands up" gesture is removed (Anton, 2026-11-29).
- One hand points at a time. The dot stays with that hand until it is lowered or the other hand is clearly higher, and hands hanging at the sides do nothing.
- When a screen or dialog opens, the button under the hand is ignored until the hand moves off it, so nothing is bought or pressed by resting.
- **Too close:** when the player's shoulders fill more than about 28% of the camera picture, a banner asks them to take a couple of steps back, in menus and during play (Anton, 2026-11-29).

In button modes the same screens work with mouse click, tap, or arrow keys and Enter (Anton).

## 6b. Score to beat (Anton, 2026-11-29)

At the party many kids take turns as new players, so the game keeps one shared target.

- **Score to beat:** the best score on this device today, with the pilot who set it. It is shared by all players, is not cleared by "New player", and starts fresh each calendar day.
- **Shown** on the start screen, under the timer during play, and on the results screen. It is hidden until someone has scored.
- **Passing it mid-round:** a "NEW TOP RUNNER!" banner, a jingle and a small burst of confetti, once per round.
- **Ending a round above it:** the results screen shows "NEW TOP RUNNER!", plays a fanfare with cheering and throws confetti. The first scorer of the day also gets this.
- A tie does not take over. Only the single best score is kept, not a top three.
- Pure logic is in `src/record.ts` with unit tests; the confetti is in `src/confetti.ts`.

## 7. Assets

Concept art is generated in the existing ChatGPT asset thread so the style matches the earlier ship, alien and asteroid art (Anton). The models are then built in Blender with the same script-based approach as iteration 1.

| Asset | Count | Notes |
|---|---|---|
| Pilot characters | 3 | Low-poly, standing pose. Also rendered to a small portrait image each for the HUD. |
| New ships | 2 | Same size, orientation and export settings as the existing ship. |
| Ship parts | 4 | Rapid fire cannon, shield generator, wing cannon (used twice), armour plates. Modelled once, recoloured per ship, and attached at each ship's mount points. |

Anton reviews the concept art before modelling starts, and the models before they go into the game.

## 8. Technical approach

- **Game rules** (`src/game.ts`): a round now starts with a loadout (lives, fire cooldown, twin shots, shield). The shield and twin lasers are new rules with unit tests. The rules stay free of browser and Three.js code.
- **Player profile** (new `src/profile.ts`): pilot, points and owned parts, with buying rules. Pure logic with unit tests, saved to `localStorage`.
- **Screens:** the game phase gains pilot select and shop. Screens stay HTML over the 3D view, like the current start and results screens.
- **Pilot select in 3D:** the existing renderer shows the three pilots and ships side by side while that screen is open.
- **Hand cursor** (new `src/cursor.ts`): turns wrist positions into a screen position and hover presses. The position maths is pure and unit tested.
- **Models:** ships and parts load as `.glb` files like today, with the same fallback when a file is missing.

## 9. How this iteration is delivered

- Work happens on the local git branch `iteration-2`.
- Everything is tested locally with `npm run dev`. Nothing is deployed to Vercel, because that site is what will be shown at the winter party (Anton).
- Deploying happens only when Anton says so.

## 10. Done when

- A player can pick any of the 3 pilots and fly that pilot's ship.
- Points from a round are added to the balance, and the shop sells the four parts at the listed prices.
- Each bought part is visible on the ship and has its effect in the next round.
- "New player" clears pilot, points and parts.
- Pilot select, results and shop can be operated end to end with the hand dot in camera mode, and with mouse, touch and keyboard.
- All new text exists in English and Swedish.
- Unit tests cover the loadout rules, the profile and buying rules, and the hand cursor maths.
- The production site is unchanged.

## 11. Left to the builder

- Exact layout and styling of the new screens.
- Hover time, cursor smoothing and the size of the hand box, to be tuned with real players.
- Sounds for hover, purchase and "not enough points", reusing existing effects where they fit.
