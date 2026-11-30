# Publishing

`explainer deliver out/<date>-<slug>` copies a QA-green run's finished files to `out/deliver/<date>-<slug>/` (or
`--to <folder>`) and prints their paths:

| File | For |
|---|---|
| `<slug>-youtube-16x9.mp4` | YouTube (the long cut, with chapters) |
| `<slug>-vertical-9x16.mp4` | YouTube Shorts, Instagram Reels, TikTok, LinkedIn, and X when it is 2:20 or less |
| `<slug>-x-9x16.mp4` | X, when the short is over 2:20 (made automatically from the short's `xDrop` beats) |
| `<slug>-youtube-16x9-sheet.jpg`, `<slug>-vertical-9x16-sheet.jpg` | contact sheets: one still per beat, to review at a glance |
| `post-copy.md` | the copy for every channel |
| `chapters.txt` | YouTube chapters (rounded up to the next second, so a click lands on the chapter card) |

## The post copy

It comes from `topic.json` `post`. To change it, edit `topic.json` and run `explainer post out/<date>-<slug>`, then
deliver again. If you edit `post.md` by hand instead, it is never overwritten: `post` checks it exactly as written.

```json
"post": {
  "youtubeTitle": "How a falling rocket lands upright",
  "shortsTitle": "How a falling rocket lands upright",
  "hook": "A giant rocket tried this week to bring both its stages home. How does a falling rocket land upright?",
  "lines": ["One to three short lines, each true to the captions."],
  "hashtags": ["#space", "#rocket", "#science", "#howitworks"],
  "hashtagsX": ["#space", "#rocket"],
  "tags": ["rocket landing", "reusable rocket", "how it works"],
  "sourcesLine": "National Academies; NASA; DLR and CNES; Astronomy magazine."
}
```

The scaffold (`explainer new`) writes `youtubeTitle`, `hook`, `lines`, `hashtags` and `tags`; replace its placeholder
hook and lines. `tags` fill the YouTube tags line; `shortsTitle` defaults to the topic's name; `hashtagsX` (one or
two) replace the hashtags in the X post; `sourcesLine` names the sources by publisher in place of every source title.

Rules the tool checks: a YouTube title under 70 characters; a Shorts title of at most 100; a real hook and 1-3 real
lines (not the scaffold's); 3-5 hashtags; at least 3 chapters, the first at 0:00, each at least 10 s; the X post within
280 characters; the brand's sign-off (`brand.json` `signOff`) on every channel when one is set; nothing that looks like
a URL, a domain or an @handle anywhere. Optional fields: `disclaimer` and `disclaimerShort` (a not-affiliated line for
a topic that names a brand), `pinned` (a suggested pinned comment), `notes` (for the person posting), `youtubeTitleAlt`.

`post-copy.md` ends with a line **"Notes for the poster: NEVER PASTE anything below this line"**: which file goes on X,
and your notes. Copy only the channel sections above it.

## Platform limits (checked October 2026)

| Platform | Length | Notes |
|---|---|---|
| YouTube | long uploads (15 min until the account is verified) | 1080p30: H.264 High, 2 B-frames, closed GOP, AAC-LC 48 kHz, moov first (what `make` writes). Chapters: first at 0:00, at least 3, each at least 10 s. |
| YouTube Shorts | up to 3:00, vertical | |
| Instagram Reels | up to 3:00 | |
| TikTok | uploads up to 10 min or more | |
| X | 2:20 and 512 MB without Premium; posts 280 characters | the X trim keeps the video under 2:20 |
| LinkedIn | 10-15 min | 9:16 plays well on mobile |

Limits move: if a platform rejects a file, check its help page. A long cut is about 50-130 MB; if a channel refuses
the size, `node tools/encode.mjs --shrink <file>.mp4` writes a `-small.mp4` copy about half the size.

Never claim more than the video shows, and keep the sources named by publisher in the copy.
