# Field & Ribbon

A fictional antique typewriter shop with a haunted 404 experience for the haX.baby 404 Hackathon. The concept comes from the builder: a wall of typewriters, a smudged `666` price tag, and a basement where an old machine can still write.

## Run locally

Use Node.js 22.12+ or 24 and npm.

```sh
npm ci
npm run dev
```

Open <http://localhost:4173>. Inspect the rusty machine or visit <http://localhost:4173/offers/the-last-correspondent> directly. Any other missing path opens the same basement.

```sh
npm run check
npm test
npm run build
npm run preview
```

The production preview also uses port 4173 by default. Stop the dev server first, or run `PORT=4174 npm run preview`.

## What works

- A walnut display cabinet against a forest-green masonry wall: three bays and two tiers on desktop, containing the six existing transparent catalogue renders. CSS cropping, shelf lips and shadows seat each machine on its shelf. The haunted render was re-exported from the same existing model to repair a truncated PNG; the other five renders are unchanged.
- Each bay places the name and parchment price label above its own machine, with natural label height. The deck and front lip sit at the fixed bottom beneath the complete display. Native product controls and the smudged `666` missing-offer link remain.
- Product detail dialogs for the five ordinary machines.
- A real navigation to a missing offer URL for the rusty machine.
- A custom document served with HTTP **404** on direct visits and reloads, including nested paths.
- A continuous Three.js basement built from original geometry: chipped masonry, split timber, pipes, storage, furniture, loose paper, a central desk and a hanging filament bulb. The supplied images guide its composition; they are not scene backgrounds or texture patches. Four original generated surface albedos add aged timber, eroded masonry, oxidized olive-painted steel and worn black typewriter enamel detail to the solid geometry.
- Cursor-driven camera head turns with damped settling, irregular instant off/on lamp flicker with a brief local filament afterglow, and separate still-camera and steady-light controls.
- Room sound is on by default and starts on the first pointer or keyboard gesture the browser permits: a low electrical hum that cuts with the bulb, faint basement air, gait-synchronized footsteps and mechanical typing sounds. **Sound on** mutes it; **Sound off** enables it again. Background tabs and unfocused windows pause sound. This follows the builder's latest request and supersedes the earlier silent-start preference.
- Click the desk or activate **Step closer** for a 4.8-second approach: the POV walks around the desk at eye height with rhythmic head bob, lateral sway and gentle roll, then stops at the keyboard side and turns the gaze downward. The final head turn keeps the camera position and lens fixed, giving an angled standing view. Portrait framing uses a wider lens selected before walking.
- A detailed original 3D typewriter with 48 separate keys and linkages, 45 hinged metal typebars and slugs, perforated ribbon spools, a travelling carriage, a rotating platen, and a pivoting left return handle.
- Native keyboard input and clickable modeled keys. A key physically depresses; its metal slug swings into the paper and springs back. Ink is painted on the paper texture at impact. Space advances the carriage without an ink strike; Enter returns the carriage, swings the left handle and feeds the paper around the roller.
- The live print line sits lower on the visible roller so the preceding row stays readable above it. The actual typebars, ribbon and ink share the lowered physical contact.
- A flexible paper mesh that wraps the platen, passes over a short lower deflector and drapes down behind the roller toward the tabletop. Margin pressure wheels hold it at the print area; the free end bends under gravity as paper feeds. Longer edits gather into a low roll on the table. **Tilt view** exposes the depth of the machine; **Read paper** looks down onto the curved sheet.
- **The Last Correspondent:** fictional missing journalist Elias Venn of **The Evening Ledger** types first. His Case 404 investigation reveals vanished tenants and a machine that copies the voices it keeps. Four narrative replies, including disbelief or refusal, converge on a required chosen name or alias. This is authored branching fiction, not an unrestricted AI chatbot.
- Plain-text reply suggestions offer possible answers; visitors must type a suggestion or their own words on the machine. The suggestions are neither buttons nor numeric commands. The final valid name is the fifth submitted answer and leads to the fictional checkout after the owner's last message finishes printing.
- **Send reply** or Ctrl/Cmd+Enter submits a reply of up to 240 characters. Enter still returns the carriage and starts a new line. Printed dialogue is immutable; only the visitor's unfinished reply can be edited.
- **Read at once** skips the current automatic printing sequence. Reduced motion also presents the owner's words immediately. **Read conversation** opens a native text dialog with completed messages and the current partial message.
- **Step away** or Escape returns to the room. The conversation and unfinished reply remain when stepping away and back. Owner printing pauses while away, while the conversation dialog is open, or while the tab/window is hidden or unfocused.
- Keyboard controls, responsive framing, locally hosted fonts, and reduced-motion handling.
- A normal native conversation and writing fallback if WebGL or scene initialization fails. **Go back** at the top right always returns home. A visible **Continue to checkout** link supplies a fallback when the name-ending prints.
- A local `/checkout/` page shows the chosen owner and a fictional ₹666 display price. **Confirm possession** completes the story receipt; no payment, address or email is collected. The returning shop marks the machine **Claimed** for that tab's session.

The native textarea remains the authoritative editable visitor draft, separate from the immutable printed transcript. Their combined text is drawn onto the real paper mesh; no screenshot, image-aligned SVG overlay, or CSS key patch supplies the machine. The owner prints character by character through the same independent typebars and ink-contact callback. Printing waits for mechanical completion at whitespace and line-feed boundaries, including repeated letters and carriage return, and leaves a clean writing row with the previous line visible. Paste and committed IME batches receive one mechanical acknowledgement; provisional IME input does not strike. The transcript and reply draft stay in the current document and are not saved across reloads; the final chosen name or alias is handled separately below.

Walking audio and camera bob share the gait in `src/walking-gait.js`. Heel impacts are scheduled ahead on the audio clock and compensate for browser-reported output latency. A stalled frame drops expired steps instead of replaying them late. Dedicated short shoe-contact and dusty-sole noise replace the earlier tonal thump; typewriter sounds retain their own mechanical resonances.

## Story and local data

Elias begins, “Leave this place, go back while you can.” He identifies himself as The Evening Ledger's missing-persons correspondent, whose final dispatch was sent at 4:04 a.m. Case 404 concerned seventeen tenants, incompatible witness accounts and a building with only two floors. The voice answering his dispatch sounded like his mother. Now the machine copies its previous occupants and waits for another signature. A single 0.72-second full-scene blackout accompanies its first intrusion when allowed by the visitor's light and motion settings. Controls remain visible, and the story can be understood without sound.

All four narrative turns offer readable suggestions and accept the visitor's own typed reply. Their local intent branches change the dialogue but reach the same ownership prompt. Completion requires a chosen name or invented alias; questions, refusals and earlier witness statements do not count as a signature. The visitor can use **Go back** instead. A valid fifth answer prints the ownership ending and automatically opens `/checkout/`, with **Continue to checkout** available as a fallback.

The runtime makes no chat API requests and sends no writing to a server. Only the normalized chosen name or alias and possession-confirmation state are kept in `sessionStorage` under `field-and-ribbon:ownership`; returning to the shop in that tab shows **Claimed** and the new owner. Transcripts and reply drafts are never stored. Reloading the 404 starts a new conversation. If storage cannot carry the name to checkout, a local name-recovery form is available there. Names are not placed in navigation URLs.

The checkout is part of the fiction, with a ₹666 display price and a local **Confirm possession** receipt. It has no payment integration, address or email fields, server order or charge. Elias Venn, The Evening Ledger, Case 404, dates, inventory and the shop identity are fictional design content.

## Deploy to Netlify

Connect the public repository to Netlify. The checked-in `netlify.toml` sets:

- Build command: `npm run build`
- Publish directory: `dist`

Vite builds three real documents: `dist/index.html`, `dist/404.html` and `dist/checkout/index.html`. `/checkout/` is a successful page; Netlify automatically serves `404.html` with status 404 when no static file matches. There is no SPA catch-all and no redirect to `/404`.

All asset URLs start with `/`, so nested missing paths do not change their location. `/`, `/checkout/`, CSS, JavaScript, fonts, catalogue images, and the favicon remain normal successful requests.

Official routing reference: <https://docs.netlify.com/manage/routing/redirects/redirect-options/#custom-404-page-handling>.

After deployment, replace the hostname below and check both **HEAD and GET** responses:

```sh
curl -I https://YOUR-SITE.netlify.app/nope
curl -I https://YOUR-SITE.netlify.app/deep/missing/route
curl -I https://YOUR-SITE.netlify.app/
curl -I https://YOUR-SITE.netlify.app/favicon.svg
curl -s -o /dev/null -w '%{http_code}\n' https://YOUR-SITE.netlify.app/nope
curl -s -o /dev/null -w '%{http_code}\n' https://YOUR-SITE.netlify.app/deep/missing/route
```

The first two and last two must report `404`; Home and the favicon must report `200`. Repeat after reloading the two missing URLs in browser DevTools with the Network document filter. Local checks do not certify host routing.

## Source map

| File                                            | Purpose                                                               |
| ----------------------------------------------- | --------------------------------------------------------------------- |
| `index.html`                                    | Shop and ordinary product dialogs                                     |
| `404.html`                                      | Missing-page explanation, semantic controls and native writing input  |
| `checkout/index.html`                           | Fictional ownership checkout and local name-recovery form             |
| `src/main.js`                                   | Shop behavior, scene loading and initialization fallback              |
| `src/basement.js`                               | Room/desk state, input, head movement and preferences                 |
| `src/correspondent-story.js`                    | Authored Elias/machine story beats and freeform-reply intent branches |
| `src/correspondent-conversation.js`             | Immutable transcript, reply draft, printing queue and lifecycle       |
| `src/basement-audio.js`                         | Original procedural sound, armed by default with a mute control       |
| `src/ownership.js`                              | Chosen-name validation and session-only ownership record              |
| `src/checkout.js`                               | Local checkout summary, possession confirmation and recovery          |
| `src/walking-gait.js`                           | Shared walking phase, camera envelope and footstep scheduling         |
| `src/room-opening.js`                           | Instant electrical cuts and local filament cooling                    |
| `src/physical-scene.js`                         | WebGL rendering, cameras, lighting, picking and disposal              |
| `src/physical-room.js`                          | Original modeled room, desk, furniture and filament bulb              |
| `src/physical-typewriter.js`                    | Solid articulated chassis, keys, metal typebars and carriage          |
| `src/physical-materials.js`                     | Seeded procedural color, bump and roughness maps                      |
| `src/room-surface-assets.js`                    | Independent loading of four original generated surface albedos        |
| `src/physical-paper.js`                         | Solid curved paper, live ink, layout and physical feeding             |
| `src/physical-mechanics.js`                     | Key, strike, ribbon, escapement and return animations                 |
| `src/typewriter.js`                             | Earlier original model and maps retained for catalogue authoring      |
| `src/catalogue-renderer.js`                     | Opt-in utility for rendering the original catalogue stills            |
| `src/style.css`                                 | Shared tokens, responsive layouts and native writing fallback         |
| `scripts/verify-physical-model.mjs`             | Direct geometry and mechanical invariant checks                       |
| `scripts/verify-physical-mechanics.mjs`         | Deterministic contact timing, rapid input, return and reset checks    |
| `scripts/verify-walking.mjs`                    | Gait/audio synchronization, latency, first step and stall checks      |
| `scripts/verify-correspondent-story.mjs`        | Story branches, typed suggestions and required ownership-name gate    |
| `scripts/verify-correspondent-conversation.mjs` | Turn ownership, physical printing queue, pause, skip and draft checks |
| `scripts/verify-ownership.mjs`                  | Name validation and session-only ownership storage checks             |
| `scripts/verify-checkout.mjs`                   | Checkout recovery, stale ownership and local confirmation checks      |
| `scripts/verify-physical-room.mjs`              | Production room geometry, merging and startup checks                  |
| `scripts/server.mjs`                            | Local development and production server with real 404 responses       |
| `netlify.toml`                                  | Host configuration                                                    |

## Assets and performance

The storefront uses saved PNG stills and a CSS cabinet, with a compact “Old keys. New stories.” introduction. Its grid has three columns above 1000px, two at 601–1000px and one at 600px or below. Existing timber and masonry albedos are reused as CSS surfaces; this storefront pass added no new media source or license. Native anchors provide navigation and scrolling, while a small `gsap.matchMedia` entrance respects reduced motion. The shop does not initialize WebGL or a smooth-scroll engine. The 404 lazy-loads Three.js, GSAP and the physical scene. Seeded noise, brush marks and fibers supply procedural material maps; canvas supplies key legends and live ink. Four original surface albedos generated with OpenAI's built-in image-generation tool add gnarly smoke-dark timber, damp eroded masonry, aged olive-painted steel and worn black typewriter enamel. Their photographic surface detail is applied to solid 3D geometry; procedural relief and roughness remain part of the material response. They live in `public/materials/`; exact prompts and provenance are recorded in [design/material-prompts.md](design/material-prompts.md). They are material tiles on modeled surfaces, not a room image or a typewriter plate. Each tile has a procedural loading fallback. No supplied reference image or historical AI-edited plate is sampled by the active scene.

Three.js `SSAOPass` adds depth- and normal-based ambient occlusion around contacting parts, followed by `OutputPass` for the final display conversion. The desk is approximately 7.2 × 4.8 scene units at a writing height of 3.5; the articulated machine uses a uniform 0.58 scene scale.

The model keeps 48 physical key assemblies and 45 typebars independently articulated. Immobile castings and rigid subassemblies are merged by material to reduce draw calls. Pixel ratio is capped, unchanged scenes skip rendering, shadow maps refresh on mechanical changes, and hidden tabs stop updates. The writing view normally stays steadily lit and only redraws when its camera, focus, text or mechanisms change; the authored intrusion briefly overrides its light when permitted. These measures do not replace performance testing on older phones.

Reduced motion disables head turns, the walking approach, bulb variation and animated mechanics while retaining immediate camera changes and native writing, and displays the owner's current response immediately. **Still camera** controls camera motion separately from typing feedback. **Steady light** prevents both idle flicker and the story blackout. Sound is desired on by default; playback waits for the first permitted pointer or keyboard gesture and can be muted from the footer.

The earlier photo/SVG implementation was rejected by the builder and replaced by the current physical scene. Its supplied reference PNGs remain in `design/references/`; the historical JPEG encodings are archived in `design/references/archive/` and are not published. The targeted AI blank-paper edit and exact prompt remain preserved and disclosed, although that image is unused. The retained `design/references/archive/basement-poster.jpg` is an unused render from an earlier procedural prototype.

The storefront's phone layout remains unverified at runtime because the available viewport tools did not produce a confirmed phone-width page. CSS breakpoints alone do not verify rendering or touch behavior on a device.

Generated catalogue files in `public/catalogue/` come from this application's own earlier procedural model. `typewriter-3.png` was re-exported from that unchanged authoring model after the old file proved truncated at 338 of 510 rows. Its repaired 179,261-byte PNG contains all 510 rows, a complete image-data stream and an end marker; no image-generation tool was used for that repair. `/?render-catalogue=1` renders those six images for saving; it is an authoring mode, not an extra valid route. Edit source, then regenerate those outputs.

See [DESIGN.md](DESIGN.md), [QA.md](QA.md), and [CREDITS.md](CREDITS.md). AI assistance is recorded in [AI-DISCLOSURE.md](AI-DISCLOSURE.md).
