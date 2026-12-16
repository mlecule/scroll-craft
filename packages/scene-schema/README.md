# Scene schema (version 5 current; 1 to 4 still accepted)

A **scene** is one scroll-driven section: a background, a palette, and up to 12 text layers that appear as the visitor scrolls. It is the single validated shape shared by the block editor, the PHP renderer, the shortcode, and import/export. Nothing else reaches the renderer.

| File | Role |
| --- | --- |
| `validate.mjs` | Reference validator (JS, no dependencies) |
| `scene.schema.json` | Documentation / editor-tooling copy (cannot express every rule) |
| `fixtures/valid/*.json`, `fixtures/invalid/*.json` | Shared test vectors: the JS and the PHP validator must agree on every one |
| `wordpress/scroll-craft-wp/includes/class-scroll-craft-scene.php` | The PHP implementation |

## Rules

- **Closed world.** Unknown keys are errors. A short list of names (`mode`, `html`, `css`, `js`, `script`, `style`, `onclick`, `id`, `src`, …) reports `unsupported_feature` instead, so the message says why.
- **Plain text only.** Strings may not contain control characters (only `text` layers may contain newlines) or anything that looks like an HTML tag (`<` followed by a letter, `/`, `!` or `?`). `5 < 6` is fine. Output is escaped anyway.
- **No media URLs.** Background media are Media Library attachment IDs, resolved on the server when rendering. The only URL in a scene is a button link: `http(s)://`, `/path`, `#anchor`, `mailto:` or `tel:`, in plain URL characters, never `//host`, `javascript:` or `data:`.
- **Bounded.** 20 000 characters of JSON, 12 layers, `span` 1.5 to 8, `overlay` 0 to 0.85, text 600 characters (headings 160, buttons 60).
- **Cross-field rules.** `background.image` required for `type: image` and only then; likewise `video`/`poster` for video. A button needs `url`; only buttons have one. Only headings have `level` (2 to 4) and may use `effect: kinetic`; buttons cannot `reveal`.

## Result

`validateScene(input)` returns `{ ok, errors: [{ path, code, message }], scene }`. Codes: `type`, `required`, `unknown_key`, `unsupported_feature`, `enum`, `range`, `length`, `format`, `not_allowed`, `too_many`, `too_large`, `markup_not_allowed`. `scene` is the normalised scene with every default filled in (colours lower-cased and expanded to 6 digits, numbers rounded to 4 places, `from` auto-staggered `0.05 + 0.15 * index`, capped at 0.9).

## Versioning

`version` is required and is `1` or `2`. **2 is current.** It is a strict superset of 1:

| New in 2 | Meaning |
| --- | --- |
| `layers[].name` | Editor label (plain text, 60 characters). Never shown to visitors. |
| `layers[].hidden` | `true` keeps the layer in the scene but does not render it. |
| `spans.tablet`, `spans.mobile` | Per-device scroll length (1.5 to 8). Omitted means "same as `span`". |

Migration is automatic and lossless: a version 1 scene validates unchanged and is normalised to version 2 with empty names, nothing hidden and no device overrides. Nothing is rewritten in the database until someone saves the scene again. A version 1 document that contains a version 2 key is refused (`not_allowed`), so the version number always tells the truth about the content. Any other version (0, 3, a string) is refused (`enum`); a reader never guesses at a newer scene.
