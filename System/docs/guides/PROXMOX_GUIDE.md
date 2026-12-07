# Proxmox Server Navigation & Defense Cheat Sheet (`192.168.28.235`)

Quick reference for navigating `mergeconflict` (`192.168.28.235`, Ubuntu 24.04 LXC) if an instructor asks to inspect directories, MongoDB databases, running services, or logs.

---

## 1. Connect via SSH

```powershell
ssh root@192.168.28.235
```

Open all 3 web apps in your browser from your laptop (forwards ports `3000`, `3001`, `3002`):

```powershell
ssh -N -L 3000:127.0.0.1:3000 -L 3001:127.0.0.1:3001 -L 3002:127.0.0.1:3002 root@192.168.28.235
```

- **ADAPT iPaaS:** `http://localhost:3000` *(hidden Batch 1 toggle: `http://localhost:3000/prank`)*
- **iHOMIS:** `http://localhost:3001`
- **WAH Hospital:** `http://localhost:3002`

---

## 2. Where Everything Is Stored (Exact Directories)

| Component | Directory / Path | Port | Notes |
| :--- | :--- | :--- | :--- |
| **ADAPT iPaaS** | `/opt/adapt-ipaas` | `3000` | Standalone server at `/opt/adapt-ipaas/apps/adapt-ipaas/server.js` |
| **ADAPT iPaaS Env** | `/opt/adapt-ipaas/.env.production` | — | Holds `MONGODB_URI`, Gemini/Groq keys, webhook URLs |
| **Go Mapper** | `/opt/adapt-ipaas/go-mapper` | `4000` | Compiled Go binary (`http://127.0.0.1:4000/health`) |
| **iHOMIS** | `/opt/ihomis` | `3001` | Standalone server at `/opt/ihomis/apps/ihomis/server.js` |
| **WAH Hospital** | `/opt/wah-hospital` | `3002` | Standalone server at `/opt/wah-hospital/apps/wah-hospital/server.js` |
| **MongoDB Data** | `/var/lib/mongodb` | `27017` | WiredTiger database files (`bindIp: 127.0.0.1`) |
| **MongoDB Config** | `/etc/mongod.conf` | — | Configured with `cacheSizeGB: 0.25` (256 MB cap) |
| **Service Units** | `/etc/systemd/system/` | — | `adapt-ipaas`, `adapt-gomapper`, `ihomis`, `wah-hospital`, `adapt-tunnel` |

Quick command to show the directories to your teacher:

```bash
ls -la /opt
ls -la /opt/adapt-ipaas /opt/ihomis /opt/wah-hospital
ls -la /var/lib/mongodb
```

---

## 3. Inspecting Each MongoDB Database (`mongosh`)

Enter the MongoDB shell:

```bash
mongosh
```

Inside `mongosh`, run:

```javascript
// 1. Show all databases
show dbs

// 2. Inspect ADAPT iPaaS database
use adapt_ipaas
show collections
db.adapt_transaction_logs.countDocuments()
db.adapt_transaction_logs.find({}, { _id: 0, id: 1, source_system: 1, destination_system: 1, status: 1, transform_engine: 1, created_at: 1 }).sort({ created_at: -1 }).limit(5)
db.app_users.find({}, { _id: 0, password_hash: 0 })
db.adapt_settings.find({}, { _id: 0 })
db.gateway_providers.find({}, { _id: 0 })

// 3. Inspect iHOMIS database
use ihomis
show collections
db.ihomis_patients.countDocuments()
db.ihomis_patients.find({}, { _id: 0, id: 1, patient_name: 1, philhealth_no: 1, status: 1, source: 1 }).limit(5)
db.ihomis_incoming_requests.countDocuments()

// 4. Inspect WAH Hospital database
use wah_hospital
show collections
db.wah_patients.countDocuments()
db.wah_patients.find({}, { _id: 0, id: 1, patient_name: 1, philhealth_no: 1, status: 1, source: 1 }).limit(5)
db.wah_incoming_requests.countDocuments()
db.wah_outbound_requests.countDocuments()

exit
```

**One-liner (without entering interactive `mongosh`):**

```bash
mongosh --quiet --eval "['adapt_ipaas','ihomis','wah_hospital'].forEach(d => { print('=== ' + d + ' ==='); db.getSiblingDB(d).getCollectionNames().forEach(c => print('  ' + c + ': ' + db.getSiblingDB(d)[c].countDocuments())); })"
```

---

## 4. Checking Services, Ports, Memory & Live Logs

```bash
# Check status of all 5 services
systemctl is-active mongod adapt-gomapper adapt-ipaas ihomis wah-hospital

# Detailed service status
systemctl status adapt-ipaas ihomis wah-hospital mongod --no-pager

# View listening ports (3000, 3001, 3002, 4000, 27017)
ss -tulpn | grep -E ':(3000|3001|3002|4000|27017)\b'

# View RAM & disk usage
free -h
df -h /

# Live logs (Ctrl+C to exit)
journalctl -u adapt-ipaas -f
journalctl -u ihomis -f
journalctl -u wah-hospital -f
journalctl -u adapt-gomapper -f
```

---

## 5. Restarting Services

```bash
systemctl restart adapt-ipaas
systemctl restart ihomis
systemctl restart wah-hospital
systemctl restart adapt-gomapper
systemctl restart mongod
```
