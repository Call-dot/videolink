# VideoLink

A customizable video upload, share-link, and embed app.

## Deploy to Vercel

1. Import `Call-dot/videolink` at `https://vercel.com/new`.
2. Vercel will detect Node.js automatically.
3. Create a Vercel Blob store in the project Storage tab.
4. Link the Blob store to the project and redeploy.
5. Confirm `BLOB_READ_WRITE_TOKEN` appears in the project's environment variables.

## Local development

```bash
npm install
npm start
```

Local development requires `BLOB_READ_WRITE_TOKEN` for uploads:

```bash
BLOB_READ_WRITE_TOKEN=your_token npm start
```

Then open `http://localhost:3000`.

## Limits

The serverless upload route currently supports videos up to 100 MB. Larger uploads require client-side direct uploads or a paid Vercel Blob plan/limit configuration.
