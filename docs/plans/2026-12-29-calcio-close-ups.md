# CALCIO '90: the close-ups again

The owner on the large figures: "the pixel art is not detail enough and they look like they don't have hands."

The third footballer was built out of rounded bones fused together. His fists were balls, his face was a few marks laid on an egg and his clothes were tubes, and three tones could not say more about them. No pose would have mended that, so the model was replaced and the poses were kept.

What changed:

- **A real body.** MakeHuman's (CC0, already used for Super Paddock's crew), loaded by `scripts/arcade/human.py` with every finger, the jaw, the eyes and the teeth on their own joints. A posture is still a line of `rig.ts`'s angles; it now also names a hand (`fist`, `open`, `point`, `hold` and so on) and a face.
- **Clothes that hang.** Shirt and shorts are cut from the skin, let out and simulated as cloth in every pose, so the folds belong to it.
- **Details by place.** Each point remembers where on the man it was before he moved, so lips, brows, cuffs, boot stripes and studs are rules in `made_of`.
- **Seven tones instead of three**, and skin shades chosen by hand on the 3-bit ladder. Most of a shirt is still exactly the side's own colour.

What did not: the 320 x 224 framebuffer, the ladder, the size of the figures, and the match sprites.

Hands are 1.15 times life size, the keeper's gloves 1.3. The first version had them at 1.32 and 1.55, which the owner found a little big.
