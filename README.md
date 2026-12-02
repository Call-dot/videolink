# VideoLink

Create a customized player from a YouTube, Vimeo, or direct video URL, then share it or embed it on another site. Embed settings travel inside the generated URL, so this works on Vercel without a database or upload storage.

## View online

https://videolink-mu.vercel.app/

## Local development

```bash
npm install
npm start
```

Open `http://localhost:3000`.

## Supported video sources

- YouTube watch, short, and embed links
- Vimeo video links
- Public direct MP4, WebM, OGG, or MOV file URLs

Direct video hosts need to allow playback from browsers. YouTube and Vimeo restrictions or privacy settings may prevent playback or embedding. Autoplay may be blocked by browsers unless the video is muted.
