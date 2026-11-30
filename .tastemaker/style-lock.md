# Field & Ribbon style lock

## Contract

Surface: warm fictional storefront leading to an immersive haunted missing-page state. Visitor: a shopper following a missing promotional offer for a vintage journalist's typewriter. The builder's chosen scene and explicit demand for an actual mechanical model are authoritative.

First viewport: typewriters and price tags on shop shelves; a continuous original modeled basement on missing routes. A distant typewriter beneath a filament bulb leads to an overhead camera view of the same physical machine. The supplied room and overhead images guide composition and material character; no reference plate is loaded into the runtime scene.

## Color contract

The owner speaks in blood-red ink (`#780b12`, fully opaque) on the physical sheet and in the recovered conversation. Visitor replies stay in dark ink; the machine's block capitals retain their separate dark treatment. This explicit builder preference applies to speaker text, including partial and fallback rendering.

| Role                | Value     |
| ------------------- | --------- |
| Shop ground         | `#e7e1d3` |
| Shop ink            | `#2d3027` |
| Olive               | `#545c42` |
| Rust                | `#8d432c` |
| Room                | `#120f0c` |
| Bone                | `#f1e6d6` |
| Secondary room text | `#c3b59e` |

Previously measured flat-token ratios: ink/ground 10.30; olive/ground 5.39; rust/ground 5.42; bone/room 15.49; secondary/room 9.48. Rendered scene text and live ink need visual checking beyond these ratios.

## Type, spacing and motion

Libre Caslon Display for display; DM Mono for paper and material details; system sans for controls. Open shelves and paper objects, no repeated rounded cards.

GSAP is the animation engine. Native shop scrolling needs no smooth-scroll dependency. Three.js renders the original room, machine and physical paper. Actual camera yaw/pitch follows the cursor with 140ms damping; the walking approach stays at eye height, stops at the keyboard side and lowers the gaze toward the machine. Controls remain fixed. Still camera disables camera movement; reduced motion additionally steadies the lamp and removes animated mechanics. Hidden tabs stop updates and reset mechanisms.

## Assets and mechanics

The builder's latest explicit request arms sound on by default, superseding the earlier silent-start/opt-in choice. Playback starts on the first pointer or keyboard gesture the browser permits, and the existing footer control mutes or enables it. The control uses the room's current typography, color and pressed-state treatment. Original procedural Web Audio supplies basement air, bulb hum/contact noise, walking and mechanical typing; no soundtrack or spoken ghost content is introduced. Audio follows the actual light state, walking dips and slug impacts, and pauses in background or unfocused tabs.

Original geometry models the room's structure, furniture, desk, bulb and typewriter. Seeded procedural maps supply oxidation, worn metal, rubber, wood and paper. Canvas supplies original key legends and live ink. The catalogue uses saved renders of the project's earlier original typewriter model. Fonts remain self-hosted with OFL notices.

The builder rejected the previous photo/SVG shortcut. The new machine has 48 physical key assemblies with moving stems and links, 45 independent hinged metal slugs, paired perforated ribbon spools, a travelling carriage, a rotating platen and a pivoting left return handle. Printable slugs reach the real curved sheet at impact; the sheet's solid vertices roll and curl upward on line feed. Space moves the physical spacebar without an ink strike. Native editing stays authoritative.

The historical reference PNGs, AI blank-paper edit and exact prompt remain preserved and disclosed. The unused browser JPEGs are archived in `design/references/archive/`, outside deployment. No reference-image fragments supply the active geometry or materials.

The lamp snaps off and on through irregular contact cuts; interface text stays steady. Steady light and reduced motion hold its illumination. The writing view normally stays lit, with one explicit 0.72-second blackout at the first machine intrusion when those preferences permit it.

## Structure and review

`page-is-the-object`: the actual machine and paper become the interface. The builder's shelf wall and full-screen room override the drawn tabbed-folder hero. No extra marketing sequence, scroll pinning or speculative feature is added.

The builder selected and authorized **The Last Correspondent**: fictional owner Elias Venn of The Evening Ledger automatically types about Case 404, missing tenants and a machine that copies voices. The visitor types a plain suggested answer or their own words; suggestions never act as clickable choices, autofill or numeric commands. Four narrative turns, including refusal and disbelief branches, converge on a required chosen-name/alias gate. The fifth valid answer prints the ownership ending, then automatically opens the fictional `/checkout/`, with a visible **Continue to checkout** fallback. This replaces the earlier witness-release/report-recovered ending. A simple top-right **Go back** link always returns home.

Printed history is immutable, each editable reply is capped at 240 characters, and readable conversation/fallback views preserve access to the story. Read at once and reduced motion skip automatic typing; stepping away, reading the dialog, hiding the tab and window blur pause it. Only the normalized chosen name/alias and possession-confirmation flag persist in session storage; transcript and draft do not. Checkout displays a fictional ₹666 price and local **Confirm possession** receipt, with no payment, address, email or server order. The shop marks the machine **Claimed** for that tab's session. Names are not transmitted or included in navigation URLs.

The implemented narrative and controls are pending visual and listening review. This project lock and the local decision log record the selected story and implementation; no personal profile is promoted and no user approval of the rendered result is inferred.
