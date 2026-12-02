# VPS MCP server

Remote MCP server (streamable-HTTP) that lets a local AI agent run commands,
edit files and manage systemd units on this box.

## Endpoints

| Endpoint | Status |
|---|---|
| `https://43-134-176-39.sslip.io/mcp` | **Needs port 443 opened** in the Tencent Cloud security group. Cert is already issued, so it works the moment 443 is allowed. |
| `https://remark-spine-pubmed-dylan.trycloudflare.com/mcp` | Works now via Cloudflare quick tunnel. **URL changes** only if `mcp-tunnel` itself restarts (restarting `mcp-vps` no longer rotates it). |

Port 443 is currently blocked by the cloud security group (verified with two
independent external checkers); the local iptables chain is empty. Port 80 is
open, but Caddy refuses to serve TLS on :80, so a stable no-console-change
HTTPS endpoint isn't possible without either opening 443 or adding a domain.

## Auth

Every request needs a bearer token. The token lives in
`/home/ubuntu/mcp-vps/.env` (`MCP_TOKEN`), mode 600.

```
Authorization: Bearer <MCP_TOKEN>
```

`/health` is the only unauthenticated route.

## Tools

| Tool | Args | Notes |
|---|---|---|
| `run_command` | `command`, `cwd`, `timeout` | bash -lc; sudo is passwordless; returns exit code + stdout/stderr |
| `read_file` | `path`, `offset`, `limit` | line-numbered |
| `write_file` | `path`, `content`, `append` | creates parent dirs |
| `list_dir` | `path` | sizes + modes |
| `service` | `unit`, `action` | status/start/stop/restart/reload/enable/disable |
| `health` | – | uptime, memory, disk, failed units |

Every tool call is appended to `/home/ubuntu/mcp-vps/audit.log` as JSON.

## Client config

### Hermes / any MCP client supporting HTTP transport

Uses the tunnel URL, which works today. Swap in
`https://43-134-176-39.sslip.io/mcp` once port 443 is open.

```yaml
mcp_servers:
  vps:
    url: https://remark-spine-pubmed-dylan.trycloudflare.com/mcp
    headers:
      Authorization: Bearer c1a5877456fef7f7493bfe529b5e2897d334bb060641ad1246157dd8e2ce7859
```

### Claude Code

```bash
claude mcp add --transport http vps https://remark-spine-pubmed-dylan.trycloudflare.com/mcp \
  --header "Authorization: Bearer c1a5877456fef7f7493bfe529b5e2897d334bb060641ad1246157dd8e2ce7859"
```

### Generic JSON (`mcp.json`)

```json
{
  "mcpServers": {
    "vps": {
      "type": "http",
      "url": "https://remark-spine-pubmed-dylan.trycloudflare.com/mcp",
      "headers": {
        "Authorization": "Bearer c1a5877456fef7f7493bfe529b5e2897d334bb060641ad1246157dd8e2ce7859"
      }
    }
  }
}
```

## Files

| Path | Purpose |
|---|---|
| `server.py` | MCP server + bearer-auth middleware |
| `.env` | token and bind config (mode 600) |
| `mcp-vps.service` | systemd unit for the server (`127.0.0.1:8080`) |
| `mcp-tunnel.service` | systemd unit for the Cloudflare tunnel |
| `Caddyfile` | TLS termination for `43-134-176-39.sslip.io` |
| `audit.log` | JSON-lines audit trail of every tool call |
| `test_client.py` | end-to-end MCP client smoke test |

## Operations

```bash
sudo systemctl status mcp-vps mcp-tunnel caddy
sudo systemctl restart mcp-vps
sudo journalctl -u mcp-vps -f
tail -f /home/ubuntu/mcp-vps/audit.log
```

Run the smoke test against any endpoint:

```bash
cd /home/ubuntu/mcp-vps && .venv/bin/python test_client.py https://<host>/mcp
```

## Rotating the token

```bash
cd /home/ubuntu/mcp-vps
NEW=$(openssl rand -hex 32)
sed -i "s/^MCP_TOKEN=.*/MCP_TOKEN=$NEW/" .env
sudo systemctl restart mcp-vps
```

## Making the stable URL work

Open inbound TCP 443 in the Tencent Cloud console
(Security Groups -> inbound rules). Nothing else needs to change: Caddy already
holds a valid Let's Encrypt cert for `43-134-176-39.sslip.io`, and the
`/mcp` + `/health` routes are already configured. Verify with:

```bash
curl https://43-134-176-39.sslip.io/health
```

## Security notes

- The server binds `127.0.0.1:8080` only; public access goes through Caddy or
  the tunnel, both TLS.
- Caddy proxies only `/mcp`, `/mcp/*` and `/health`; everything else is 404.
- The bearer token is compared with `hmac.compare_digest`.
- `run_command` is full `bash` with passwordless sudo — this is root-equivalent
  access by design. Treat the token like an SSH private key. Rotate it if it
  leaks, and keep `audit.log` for forensics.
