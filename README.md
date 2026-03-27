# TON Sites Builder

Constructor for TON Sites with:

- Wallet connect via TonConnect
- One-page editable template + custom HTML upload
- Publish to TON Storage using `storage-daemon` (optional but real when provided)
- DNS bind flow UI (DNS txHash recorded; real on-chain bind requires TON wallet tx integration)
- Release history per project

## Deploy on Vercel (production)

This project now uses Vercel serverless routes in `api/*` for create/edit/publish/link flows.

Required env vars in Vercel:

- `KV_REST_API_URL`
- `KV_REST_API_TOKEN`

Those are provided automatically when you add Vercel KV to the project.

## Run (local UI only)

```bat
npm run dev
```

UI: `http://localhost:5173`

## Build UI and publish as TON Site

```bat
npm run build
node scripts\publish-ui-to-ton-storage.mjs --storage-daemon=C:\path\to\storage-daemon --dir=C:\Users\leviv\tonsite\dist
```

## Important

- `Publish to TON Storage` currently generates a deterministic `bagId` placeholder in API (for product flow stability).
- `Link TON DNS` currently stores a deterministic tx hash placeholder.
- Final on-chain TON Storage upload + TON DNS write needs dedicated TON worker integration.
