# Google Play listing

Texts and graphics for the Play Store listing, one folder per listing language
(`cs-CZ` is the default; `en-US`, `sk`, `uk` are translations). How to use them
and how to regenerate the images: [docs/play-store.md](../../docs/play-store.md).

- `title.txt` (≤ 30), `short_description.txt` (≤ 80), `full_description.txt` (≤ 4000)
- `phone/` 8 phone screenshots, 1080×1920, from the fake backend (invented data)
- `feature-graphic.png` 1024×500, drawn from `feature-home.png` (the home screen at 1080×2340,
  a modern phone's 9:19.5, so the phone in the graphic has real proportions; not uploaded)
- `../icon-512.png` app icon, shared by all languages

When a feature in the description changes, update all four languages.
