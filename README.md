# VideoLink

Create a customized player from YouTube, Vimeo, or direct video URLs, then share it or embed it elsewhere. Each link carries its validated settings in a URL-safe token, so no database or upload storage is needed.

## Deploy to Vercel

Import `Call-dot/videolink` at `https://vercel.com/new`. No environment variables or storage service are required. The Vercel configuration serves static files from `public/` and routes app endpoints through the Express function.

## Local development

```bash
npm install
npm start
```

Open `http://localhost:3000`.

## Supported sources

- YouTube watch, short, and embed links
- Vimeo video links
- Public direct MP4, WebM, OGG, or MOV file URLs

Direct video hosts need to allow playback from browsers. YouTube and Vimeo restrictions or privacy settings may prevent playback or embedding. Autoplay may be blocked by browsers unless the video is muted.

The settings are encoded, not encrypted. Anyone with a generated link can inspect its source URL and player options.
