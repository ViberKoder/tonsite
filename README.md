# TON Sites Builder

Constructor for TON Sites with:

- Wallet connect via TonConnect
- One-page editable template + custom HTML upload
- Publish to TON Storage using `storage-daemon` (optional but real when provided)
- DNS bind flow UI (DNS txHash recorded; real on-chain bind requires TON wallet tx integration)
- Release history per project

## Run (dev)

Two processes:

### API

```bat
set PORT=8787
node server\index.mjs
```

### UI

```bat
npm run dev
```

UI: `http://localhost:5173`
API: `http://localhost:8787`

If `npm install` fails due to network restrictions, you can reuse the already present root `node_modules` by creating a junction:

```bat
mklink /J node_modules C:\Users\leviv\node_modules
```

## Build UI and publish as TON Site

```bat
npm run build
node scripts\publish-ui-to-ton-storage.mjs --storage-daemon=C:\path\to\storage-daemon --dir=C:\Users\leviv\tonsite\dist
```

## Env

Create `.env` (see `.env.example`):

- `STORAGE_DAEMON_BIN` path to `storage-daemon` to create real `bag_id`
- `VITE_API_BASE_URL` so the TON-hosted UI can call your HTTP API
