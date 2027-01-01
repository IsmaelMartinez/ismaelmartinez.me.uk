# Two Casks: the cast redrawn as 1990 sprites

Date: 2027-01-01

## Why

The owner likes the game but finds the characters far too rounded, and asked for pixels like those of CALCIO '90, more 80s and 90s. Side by side at the same scale the difference is not the size of the pixels, which is the same, but what is done with them.

CALCIO '90 has small heads on square shoulders, thin limbs, daylight between the arms, the legs and the trunk, three flat tones to a material, strong colours from the Mega Drive's ladder of eight steps to a channel, and a line that is nearly black. Two Casks had large domed heads with no neck, arms like sausages laid against a barrel, legs that ran together, and so many tones in between that the figures looked airbrushed. The places behind them are all straight edges, which made it worse.

## The style

Paco (`paco.ts`) is the model, and `Sheet.finish` in `figure.ts` does for everybody what can be done by rule.

1. The head is about a quarter of the height (Paco: 13 by 12 pixels of 42). Its top is flat or stepped, its jaw is square, and it stands on a neck that can be seen.
2. Shoulders are square and wider than the waist. Somebody fat is a box with corners and not a ball.
3. Arms are 4 pixels at the sleeve and 3 at the forearm, legs 5 and 4, more for the heavy ones. Between the legs, and between an arm and the body where the pose allows it, there is a gap one can see through.
4. Three tones to a material, in flat planes with straight edges: light on the left, dark on the right. No single pixels of texture, no dithering, no gradients.
5. Every colour is stepped to the ladder and the line round a figure is nearly black on the dark side (`stepped`, in the finish).
6. The silhouette has corners: steps of two and three pixels, not one by one round a curve.

Nobody changes height, place or character. The top of a head, the feet, and where a hand meets a prop stay where they were, because balloons, buttons and props are placed by them.

## The work

1. The finish and Paco, by hand, as the model. Done first.
2. The rest of the cast, by module, no two workers in one file: the passers-by, the crew, the elders and the house, the fiesta and the butcher's family, the single characters, the animals and the bridge, and everybody in Paco's family of drawings.
3. What borrows from those: the dance, the kiss, the deck, the butcher's crowd and the close-ups.
4. Two reviews of pictures, before and after: one of the style over the whole cast, one of the game played in every place, and their findings mended.
5. Lint, types, the tests of the game, a build, and a pull request.

## Not in it

The places, the icons, the words, the rules, the sound, and how the picture is scaled to the page.
