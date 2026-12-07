# Safe Proxmox Deployment Guide (`adapt-ipaas` + `go-mapper` + Custom Link)

This deploys **only** `adapt-ipaas` (port `3000`), `go-mapper` (internal port `4000`), and a **Cloudflare Tunnel** so teammates can access it via a shareable HTTPS link without opening any school firewall ports.  
It does **not** deploy `ihomis` or `wah-hospital`.

---

## Option 1: 1-Command Automated Deploy (from Windows on School LAN)

Once connected to the school network, open PowerShell in `System/` and run:

```powershell
.\scripts\deploy-proxmox.ps1
```

What the script does automatically:
1. Checks `192.168.28.235` first — if it is the **Proxmox VE host** (`pveversion`), it **stops safely without touching the host**, lists your VMs/LXCs, and tells you to pass `-HostIp <VM_IP>`.
2. Generates `apps/adapt-ipaas/.env.production` from your local `.env.local` (if missing), disabling `localhost:3001`/`3002` webhook overrides and generating a random `JWT_SECRET`.
3. Syncs only `adapt-ipaas` + `go-mapper` to `/opt/adapt-ipaas/System` (no `node_modules` or dummy apps' `src/`).
4. Installs Docker (if missing), builds and starts `go-mapper`, `adapt-ipaas`, and a **public HTTPS link** (`tunnel-quick` -> `https://<random>.trycloudflare.com`).
5. Prints both the **School LAN URL** (`http://<VM-IP>:3000`) and the **Shareable HTTPS Link**.

### Want a permanent custom domain link (e.g. `https://adapt-ipaas.yourdomain.com`)?
1. In **Cloudflare Zero Trust -> Networks -> Tunnels**, create a tunnel and point its Public Hostname to service **`http://adapt-ipaas:3000`**.
2. Add `TUNNEL_TOKEN=<your-token>` to `System/apps/adapt-ipaas/.env.production`.
3. Re-run `.\scripts\deploy-proxmox.ps1` (it auto-switches to `--profile tunnel-custom`).

---

## Option 2: Manual Commands Inside the Proxmox VM/LXC

If `192.168.28.235` is the Proxmox host, create an Ubuntu/Debian VM (`2 vCPU`, `2-4 GB RAM`, `16 GB disk`, bridge `vmbr0`) in `https://192.168.28.235:8006`, SSH into the VM, then run:

```bash
mkdir -p /opt/adapt-ipaas
git clone https://github.com/APC-SoCIT/APC-2026-2027-T1-IT241-Grp3-WAH4PCE-An-AI-Driven-Interoperability-Bridge-for-iHOMIS.git /opt/adapt-ipaas
cd /opt/adapt-ipaas/System
cp apps/adapt-ipaas/.env.production.example apps/adapt-ipaas/.env.production
nano apps/adapt-ipaas/.env.production   # set MONGODB_URI (default: bundled mongo container), Gemini/Groq keys + JWT_SECRET
bash scripts/deploy-vm.sh
```

---

## Useful Commands on the VM

```bash
cd /opt/adapt-ipaas/System

# See the current Quick Tunnel HTTPS link
docker compose logs tunnel-quick | grep trycloudflare

# Check container health
docker compose --profile tunnel-quick ps

# Stop cleanly
docker compose --profile tunnel-quick down
```
