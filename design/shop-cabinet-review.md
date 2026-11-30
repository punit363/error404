# Antique shop direction and review

The page is the shop's display cabinet. Field & Ribbon's six original machines, their paper price tags and the unlisted rusty machine form the composition. The real link behind the smudged `666` remains the live interaction that connects the warm shop to its forgotten basement.

## Direction

The design-taste draw selected **The page is the object**, seed `1530462997`, keeping the established Caslon/DM Mono typography and walnut/olive/bone materials. The user's explicit shelf-wall brief determines the physical object: a three-bay, two-tier cabinet rather than the dealt paper-card hero. The existing catalogue renders and original timber/masonry albedos are reused. No supplied basement reference plate, new stock photograph or new generated product image is used.

The claims are simple: this is an antique typewriter shop (title and visible machines); visitors can inspect six distinct pieces (six named renders with prices and product details); one piece does not belong in the catalogue (the rusty machine and smudged price link); the shop favors traces of use (the short closing note).

## Composition and motion

A compact introduction leads immediately to the cabinet. Timber uprights divide dark shelf bays; top decks, front lips, contact shadows and aged paper tags make the images read as objects resting on wood. Three columns become two at 1,000px and one at 600px. Names and prices precede their corresponding images in the same bay. Natural-height labels accommodate wrapped names, while the wooden deck and front lip sit below the complete display. Alpha bounds determine image-specific transparent-gutter compensation. The Unlisted uses a smaller image scale so its paper and full body fit below the label.

Native scrolling and anchors remain the scrolling system. The original storefront does not need WebGL or a new scroll dependency. GSAP matchMedia supplies a brief entrance and reverts it when reduced motion is selected; content remains present without script. Pointer hover is additive and does not gate inspection. The clipped price link has an inset dark focus outline.

## Desktop look-and-fix review

- The initial pass had too much introduction above the cabinet; the headline is now compact and the redundant eyebrow is removed.
- The earlier baseline-only adjustment missed an incomplete image file. The haunted PNG was truncated at 338 of 510 rows; the same model was re-exported through the existing catalogue renderer. The repaired 179,261-byte image contains all rows and the PNG end marker. Its actual alpha bounds now determine the floor baseline.
- The initial shelf beam separated each image from its label, visually assigning the label to the machine below. Labels now sit above their own image within the same bay, and the shelf terminates the complete item. Labels have natural height; the price-link focus outline stays inset and dark against paper.
- The final desktop composition has a clear cabinet focal point, a consistent forest-green/walnut palette, readable prices and six distinct product silhouettes. Product inspection and the 404 link remain real controls. The corrected captures are `artifacts/shop-grouped-bays.jpg` and `artifacts/shop-grouped-page.jpg`. Photographic realism is limited by the original stylized catalogue renders; they were deliberately retained.

The house-style heuristic flags gradients, shadows and monospace. Here the new gradients/shadows model the user-requested physical shelf lighting and timber depth; the mono face belongs to literal typewriter price slips. The shared CSS also contains existing basement UI rules outside this shop pass. These intentional exceptions are recorded rather than described as a zero-failure automated style audit. No cross-device quality score is asserted.

## Verification limits

Native desktop browser review at 1,280 × 720 covered the opening, all six shelves, product dialog, Escape/focus restoration, keyboard traversal to the smudged tag, the missing-offer link and Home recovery. Fresh build, syntax and formatting checks pass. No automated browser end-to-end suite was added. The IAB viewport override was previously ineffective; the Chrome attachment attempt now reports that the desktop app needs an update. The 1,000/600px responsive rules have a source review, but tablet, phone, touch, software-keyboard and runtime OS reduced-motion rendering are not certified by the desktop screenshots.
