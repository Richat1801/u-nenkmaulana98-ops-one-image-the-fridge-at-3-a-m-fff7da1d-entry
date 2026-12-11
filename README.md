# One Image: The Fridge at 3 A.M.

![make.fun bounty](https://make.fun/badge/u-nenkmaulana98-ops-one-image-the-fridge-at-3-a-m-fff7da1d.svg)
![rank](https://make.fun/badge/u-nenkmaulana98-ops-one-image-the-fridge-at-3-a-m-fff7da1d/Richat1801/u-nenkmaulana98-ops-one-image-the-fridge-at-3-a-m-fff7da1d-entry/rank.svg)
![reward](https://make.fun/badge/u-nenkmaulana98-ops-one-image-the-fridge-at-3-a-m-fff7da1d/Richat1801/u-nenkmaulana98-ops-one-image-the-fridge-at-3-a-m-fff7da1d-entry/reward.svg)

Entry for the make.fun bounty [One Image: The Fridge at 3 A.M.](https://make.fun/bounty/u-nenkmaulana98-ops-one-image-the-fridge-at-3-a-m-fff7da1d)

Inside the fridge at 3 a.m. — the clock on the top shelf says so — the
pickles have escaped their jar (lid ajar, top shelf) for their nightly
poker game on a green-felt table under the fridge bulb. The left pickle is
sweating and shoving his last chips in; the right one is smug behind a
towering stack and a hand full of reds; the dealer in the green visor is
unimpressed. The milk carton stands guard with a flashlight, the cake in
sunglasses pretends its missing slice never happened, three eggs watch from
their carton, and the cheese sleeps through all of it.

## How it works

`main.ts` (Node 22, standard library only, no network, deterministic)
renders the scene procedurally into a float framebuffer with signed-distance
primitives (ellipses, rounded rectangles, capsules, polygons) with
anti-aliased edges, then encodes a 1024×1024 PNG with its own encoder
(`node:zlib` deflate + CRC32) and writes it to `/output/entry.png`.

Run locally:

```sh
node main.ts            # writes /output/entry.png
node main.ts out.png    # writes to a chosen path instead
```

## License

MIT — see [LICENSE](LICENSE).
