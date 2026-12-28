# Deploy: Nexus Shantiniketan twin on astrikos.xyz

POC name `nexus`. Ports 3303 / 4303 are the next free pair in the deployment convention: add the row
`| nexus | 3303 | 4303 | live |` to the port registry before deploying.

## Processes

| Tier | Port | Subdomain | pm2 name | Cloudflare | nginx file |
| --- | --- | --- | --- | --- | --- |
| Frontend (static SPA) | 3303 | `nexus.astrikos.xyz` | `nexus_3303` | Orange | `astrikos.conf` |
| Backend (REST + websocket) | 4303 | `nexus-api.astrikos.xyz` | `nexus_be_4303` | **Gray** | `astriverse.conf` |

## On the server

Needs Node 20.19+ or 22.12+, `pm2` and `serve` (`npm i -g pm2 serve`).
Copy **both `app/` and `data/`**, side by side: the server and the build read `../data`.

```bash
cd app

# Not in git, so create it on the server BEFORE building. Without it the frontend
# builds fine but looks for the backend on its own host and shows no data.
cat > .env.production <<'EOF'
VITE_API_URL=https://nexus-api.astrikos.xyz:8443
VITE_SOCKET_URL=https://nexus-api.astrikos.xyz:8443
EOF

npm install
npm run build                                   # -> app/dist

# Frontend
pm2 start serve --name "nexus_3303" -- ./dist -s -p 3303

# Backend. ALLOWED_ORIGINS is the frontend address, exactly as the browser shows it.
PORT=4303 ALLOWED_ORIGINS=https://nexus.astrikos.xyz:8443 pm2 start server/index.mjs --name "nexus_be_4303"

pm2 save
```

The backend listens on `127.0.0.1` only, so it is reached through nginx. Run **one instance**: the
simulator's state lives in memory, and a restart resets it.

## nginx

`/etc/nginx/conf/astrikos.conf` (frontend):

```nginx
server {
    listen 8443 ssl;
    ssl_certificate     /etc/certs/astrikos.xyz/fullchain.pem;
    ssl_certificate_key /etc/certs/astrikos.xyz/privkey.pem;
    server_name nexus.astrikos.xyz;
    location / {
        add_header 'Access-Control-Allow-Origin' '*' always;
        proxy_pass http://127.0.0.1:3303;
    }
}
```

`/etc/nginx/conf/astriverse.conf` (backend; the `map $http_upgrade $connection_upgrade` block must be
at the top of this file, once):

```nginx
server {
    listen 8443 ssl;
    ssl_certificate     /etc/certs/astrikos.xyz/fullchain.pem;
    ssl_certificate_key /etc/certs/astrikos.xyz/privkey.pem;
    server_name nexus-api.astrikos.xyz;
    location / {
        proxy_pass http://127.0.0.1:4303;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_connect_timeout 7d;
        proxy_send_timeout 7d;
        proxy_read_timeout 7d;
        proxy_buffering off;
    }
}
```

Apply: `sudo nginx -t && sudo systemctl reload nginx`

## Verify

```bash
curl -k https://nexus.astrikos.xyz:8443                 # SPA HTML
curl -ik https://nexus-api.astrikos.xyz:8443/api/kpis \
  -H 'Origin: https://nexus.astrikos.xyz:8443'          # 200 with Access-Control-Allow-Origin
```

Then open the frontend: floor head-counts and the clock moving means the websocket works.

## Know before you share the link

There is no login. Anyone with the address can run stories, change the clock and reset the demo.
The origin check stops other websites from doing that through a visitor's browser, not a direct request.
All telemetry is simulated.

## Local demo (unchanged)

In `app/`: `npm run build:local`, then `npm run server`, then open http://127.0.0.1:4180.
Use `build:local`, not `build`: `build` points the frontend at the deployed backend.
