# Scenes: format versions, import/export and the HTML Edition bridge (Scroll Craft 0.4.0)

## Scene schema versions

| Version | Status | What it adds |
|---|---|---|
| 1 | valid forever | Everything shipped in 0.1.x and 0.2.0 |
| 3 | current (0.4.0) | root `layout` (stage, hero, cta, split, gallery, horizontal, sequence, typographic, parallax, product, reveal), `motionControl` and `inlineFormat` (booleans); layer types `image` (a picture: `image` attachment, `alt` or `decorative`, `direction`, `depth`, `scaleTo`, `rotateTo`, caption in `text`) and `stat` (a number that counts up: `value`, `suffix`, label in `text`); per-layer `ease` and `fx`. Version 3 keys are refused in version 1 and 2 documents. **Rollback safety:** a scene that uses none of these is saved as version 2, so 0.3.x can still read it. A picture layer with no file yet may be saved as a hidden placeholder, which is how presets and imports leave pictures for the person to add. |
| 2 | valid (0.3.0) | per-layer `name` (editor label, at most 60 plain characters) and `hidden` (boolean); root `spans` `{tablet, mobile}` (per-device scroll length) |

**Migration is automatic and lossless.** A version 1 scene validates unchanged, is normalised to the version 2 shape (`name:""`, `hidden:false`, `spans:{tablet:null,mobile:null}`) and renders exactly as before. A version 1 document may not use the new keys (they are refused with `not_allowed`), so an old plugin never receives something it would misread. Existing pages, saved scenes and Elementor widgets from 0.1.x and 0.2.0 need no action and are not rewritten until someone saves them. Version 3 and above is refused with a clear message ("made by a newer Scroll Craft").

The JavaScript reference validator (`packages/scene-schema/validate.mjs`) and the PHP validator (`Scene`) are held to identical behaviour by the shared fixtures in `packages/scene-schema/fixtures/`.

## Exchange file (`.json`)

```json
{
  "format": "scroll-craft-scene",
  "exchange_version": 1,
  "generator": "scroll-craft-wp 0.3.0",
  "name": "Product launch",
  "description": "",
  "scene": { "version": 2, "span": 3, "layers": [ { "type": "heading", "text": "Hello" } ] },
  "media": [ { "role": "background.image", "kind": "image", "filename": "hero.jpg", "mime": "image/jpeg", "width": 2400, "height": 1350, "alt": "" } ]
}
```

- **Media are never embedded and never referenced by ID or URL.** The `media` list says what the scene needs (role, file name, type, size). After import the person chooses their own Media Library files, so a file can travel between sites whose attachment IDs differ. Nothing is downloaded automatically.
- **Pictures in layers** are listed in `media` as `layer.image.N` (N is the layer's position, 0 to 11), exactly like backgrounds: role, file name, type and size, never an ID or URL. On import the person chooses a file for each; an unchosen picture stays a hidden placeholder and the scene still works.
- **What an export contains, and why.** Two different things travel, and they are described differently on purpose:
  - *Content the person chose to put in the scene*: the words, link destinations, the picture's description (alt text), colours, timing, and the **file names and alt text** of the chosen Media Library files (so the receiver knows what to look for). These are the author's own content and are shown in the export preview before it is downloaded.
  - *Private metadata the plugin could collect but does not*: attachment IDs, upload URLs and paths, the site address, user names and e-mail addresses, post IDs, nonces, options, API keys and credentials. None of these is ever read into an export; a test scans the output for each.
  - A file name or alt text is the author's content, but it can still be personal (a file called `jane-doe-passport.jpg`). The export dialog therefore shows them, and the HTML export lists them again under "Media". Check them before sharing.
- **No private data.** Exports contain no attachment IDs, site address, file paths, user names, e-mail addresses, nonces, options or credentials (a test scans the output for each).
- **Validation is strict and closed-world:** at most 100,000 bytes, JSON depth at most 12, known keys only, versioned, markup in text refused, links limited to safe schemes, media roles `background.image|video|poster` and `layer.image.0` to `layer.image.11`, MIME types limited to JPEG, PNG, GIF, WebP, AVIF, MP4 and WebM (never SVG), file names plain base names whose extension matches the kind and that contain no executable extension anywhere (`shell.php.png` is refused).
- **A failed import changes nothing.** The file is parsed and validated completely before anything is written, and a good import always creates exactly one **new draft** scene; it never overwrites or publishes. Errors name the path, the rule and the fix ("scene.layers[0].text: markup is not allowed").
- **Permissions.** The REST routes need `edit_posts` plus the cookie nonce (`X-WP-Nonce`); per-item routes also check `edit_post` / `delete_post`; admin-post handlers use `check_admin_referer` and a capability check. Anonymous and subscriber requests are refused on every route.

## REST API (namespace `scroll-craft/v1`)

`GET /presets`, `POST /presets`, `POST|DELETE /presets/{id}`, `POST /presets/{id}/duplicate`, `GET /scenes`, `POST /scenes/validate|save|get|import|export|export-html`, `POST /elementor/settings|scene`. Request and response bodies are JSON; errors are `{ok:false, errors:[{path, code, message}]}`.

## Presets

Eleven original, built-in presets (fade-in content, slide-in content, parallax imagery, pinned storytelling, product showcase, image reveal, animated typography, scroll video, multi-layer story, hero banner, call to action). Each starts on a colour background and lists the pictures or video the person needs to add. People can apply, preview, duplicate, rename and delete **their own** presets (stored as a non-public post type, at most 100, with no attachment IDs). Built-in presets are read-only. No third-party or competitor templates are included.

## HTML Edition bridge

**Export HTML** (block editor, Elementor panel, or Scroll Craft > Library) produces one standalone `.html` file built from the same PHP renderer, scoped stylesheet, plugin stylesheet, `frontend.js` and engine build that WordPress uses (so the markup and behaviour are the same as the published page). It needs no WordPress, no network and no build step.

- Media are referenced as `media/<file name>` next to the page; the file lists exactly which files to copy there. A missing file leaves the page readable.
- Video scrubbing needs the page to be served over HTTP; browsers restrict it on `file://`. The export says so.
- **Nothing is silently dropped.** Every note is shown to the person and written as a comment at the top of the file: hidden layers are left out (reported), layer names are editor labels and not included (reported), a missing media file, an empty page.
- It is **not** the classic Claude Code skill output: the page carries the scoped engine build used by the plugin, which is the same engine source as `packages/engine`, not the skill's own generated stylesheet. The classic skill and the standalone engine are untouched (their golden hashes are unchanged).

## Not supported (and said so in the interface)

- Easing curves per layer: the engine has no per-layer easing, so the interface does not offer it.
- Inline rich text (bold, links inside a sentence): text is plain by design; markup is refused.
- Worldflight mode in the scoped build, Elementor Pro / PRO Elements specific features, dynamic tags in text.
- Bundling media inside an export file.
