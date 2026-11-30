# Narration (experimental)

The English pair is captions only, over synthesized cues and a soft music bed. The kit can also make a **narrated cut**
in another language: the same world and timeline, the captions translated, one sentence at a time, each appearing
when an AI voice starts saying it. It was built and tested for Hindi (with Bengali and Telugu prepared) using Sarvam's
Bulbul voice; it needs a Sarvam API key and a person who reads the language to approve the text.

Voice is off by default. A narrated cut is made only after a reviewer has approved its text:

1. **Translate**: `node tools/voice.mjs translate <slug> --lang hi --cut short` lists the captions; write each into
   `topics/<slug>/voice/hi/translation.json` (with an honest back-translation, and spoken forms for numbers and units)
   and the topic's terms into `topics/<slug>/glossary.json`.
2. **Review**: `node tools/voice.mjs review <slug> --lang hi --cut short` checks every line and writes
   `voice/hi/review.md` for the reviewer.
3. **Approve** (the reviewer, never the agent on its own): `node tools/voice.mjs approve <slug> --lang hi --by "<name>"`.
   Any later edit voids the approval.
4. **Make**: `explainer make <slug> --only short --palette-9x16 <p> --lang hi` with `SARVAM_API_KEY` in the
   environment (never paste a key anywhere). `--dry` runs the whole chain against a local mock (`tools/sarvam-mock.mjs`)
   and names every file `...-DRY-mock-audio`; dry runs are never delivered.

QA adds checks for narration: every caption narrated, each clip inside its beat, caption onsets within one frame of
voice onsets, no clipped heads or tails, the voice at least 10 dB over the bed, -15 LUFS. `tools/voice-lib.mjs` has the
whole design. Pronunciation fixes go in the topic's glossary or in `pronunciation.json`.
