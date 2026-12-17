# sage-render

Remotion renderer for short vertical marketing videos: real photos, Arabic overlay text
revealed word by word, optional glass stat card, one color grade.

The photos and the voiceover are produced elsewhere and passed in as props; this repo only
renders the video.

## Use

```bash
npm ci
npx remotion render src/index.tsx Main out.mp4 --props=props.json --concurrency=2
```

`props.json`:

```json
{
  "fps": 30,
  "width": 1080,
  "height": 1920,
  "scenes": [
    { "text": "نص عربي هنا", "img": "https://example.com/1.webp", "dur": 6.2, "value": 90, "unit": "%" },
    { "text": "سطر تاني", "img": "https://example.com/2.webp", "dur": 5.5 }
  ]
}
```

Or run the `render` workflow from the Actions tab with the same JSON.

## Notes

- Arabic text is drawn by the browser, never by an image model. `public/fonts/Cairo.ttf` is bundled
  so the layout is identical everywhere. Cairo is licensed under the SIL Open Font License 1.1.
- `src/Video.tsx` is the photo + text composition, `src/Anim.tsx` is the shape/text one.
- Long lines are split into explicit rows and centered; each word fades in on its own beat.
