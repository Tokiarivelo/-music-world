# OVHcloud VPS — low-cost deployment guide

Goal: run the full stack (caddy, web, api, worker, postgres, redis) on **one small OVHcloud VPS** instead of a Public
Cloud instance. The detailed runbook stays in `infra/README.md` § Deploy; this guide only covers the choices that
reduce cost. Prices change: check the current OVHcloud VPS page before ordering.

## 1. Pick the machine

Source: the OVHcloud VPS configurator (France, "VPS 2027" range, checked 2 Dec 2026). Prices are excl. VAT
(add 20 % in France) and may change: always trust the order summary.

| Plan | Specs | 12-month price | No commitment | Fit |
|---|---|---|---|---|
| VPS-1 | 2 vCore / 4 GB / 40 GB NVMe / 500 Mbps | 3.81 € | ~4.49 € | Site + demo only; Demucs risks OOM |
| **VPS-2 (recommended)** | 4 vCore / 8 GB / 75 GB NVMe / 1 Gbps | **7.21 €** | **8.49 €** | Whole stack incl. Demucs |
| VPS-3 | 6 vCore / 12 GB / 100 GB NVMe / 2 Gbps | 10.40 € | ~12.24 € | Several analyses at once |
| VPS-4 | 8 vCore / 24 GB / 200 GB NVMe / 3 Gbps | 19.96 € | – | Not needed |

All plans: unlimited traffic (Europe), daily backup included, local NVMe storage included.

**Recommendation: VPS-2.** Start with **no commitment** (8.49 €/month), switch to 12 months once the app is stable.

### Commitment period

| Period | Discount on the monthly price |
|---|---|
| No commitment | 0 % |
| 6 months | 5 % |
| 12 months | 15 % (8.49 € → 7.21 €) |

- The configurator shows a **per-month price** with a discount; it does not say the 12 months are paid at once.
  Check the payment schedule in the order summary before paying. Do not assume a single payment.
- The subscription **auto-renews for the same duration** to keep the discount. To stop, disable renewal in the
  customer area **before** the expiry date.
- Saving of 12 months vs none on VPS-2: ~15 € per year. Not worth locking in before the app is deployed and tested.

### Location (datacenter)

The configurator has three tabs: **Europe**, **North America**, **Asia/Oceania**. Choose the tab nearest to most of
your users, and the audio latency matters less than the first-load time and the Quest Browser connection.

- The saved page was on the **Asia/Oceania** tab with **Singapore** pre-selected in the cart. **Change it**: switch
  to the Europe tab and pick a Europe datacenter if your users are in Europe/France.
- Asia-Pacific VPS have a **monthly traffic quota** (1 TB for VPS-2), then the bandwidth drops to 10 Mbit/s. Europe
  shows unlimited traffic.
- Changing the location later means a new VPS and a data migration: decide before ordering.

### Image and options

| Choice | Pick | Why |
|---|---|---|
| Image | **Ubuntu 24.04 LTS** (free) | The runbook and scripts are written and tested for 24.04. 26.04 is offered (and pre-selected), but untested here. |
| Storage | Local NVMe (included) | Nothing to choose |
| Automated Backup Standard | Included (0 €) | Daily backup, keep it |
| Snapshot backup | Skip (0.50 €/month) | Take one manually only before risky changes |
| Automated Backup Premium | Skip (1.84 €/month) | `backup-db.sh` + `scp` is enough |
| Extra storage | Skip (2.15 €/month for 50 GB) | 75 GB is enough; see disk checks below |
| Windows Server | Never | +8 € |

**Order checklist:** VPS-2 · no commitment · Europe datacenter · Ubuntu 24.04 · your SSH key · total ≈ 8.49 € HT/month.

### Links

| Service | Link |
|---|---|
| OVH VPS order | https://www.ovhcloud.com/fr/vps/ |
| OVH Manager | https://www.ovh.com/manager/ |
| Domain (OVH) | https://www.ovhcloud.com/fr/domains/ |
| Cloudflare R2 (optional) | https://dash.cloudflare.com/ |
| Brevo SMTP (free) | https://www.brevo.com/ |
| UptimeRobot (free) | https://uptimerobot.com/ |
| Let's Encrypt (handled by Caddy) | https://letsencrypt.org/ |

### Monthly budget

| Item | Cost |
|---|---|
| VPS-2 | ~7.21–8.49 € HT |
| Domain | ~10–15 €/year |
| HTTPS (Let's Encrypt) | 0 € |
| Brevo SMTP | 0 € (300 e-mails/day, "Sent with Brevo" footer) |
| Cloudflare R2 | 0 € up to 10 GB, then ~0.015 $/GB-month, no egress fee |
| UptimeRobot | 0 € |
| LLM keys | Usage-based; 0 € with the mock fallback |
| **Total** | **~9–10 € TTC/month + domain** |

### How to create each

1. **VPS**: order page → plan, Ubuntu 24.04, region, paste your public key (`cat ~/.ssh/id_ed25519.pub`; create one
   with `ssh-keygen -t ed25519`). The IP arrives by e-mail and in the Manager.
2. **Domain**: order at OVH, then Web Cloud → Domains → DNS zone → add an `A` record to the VPS IP. Check with
   `dig +short <domain>`.
3. **Brevo**: create an account → SMTP & API → generate an SMTP key → fill `SMTP_*` in `infra/.env`; verify the sender
   domain.
4. **R2** (optional): R2 → create a private bucket and an API token (read/write on that bucket) → the five `S3_*`
   values.
5. **UptimeRobot**: HTTPS monitor on `https://<domain>/api/health`.

## 2. Where the money actually goes (and the savings)

1. **Demucs (stem separation) is the only heavy part** (RAM and CPU). Everything else fits in ~1.5 GB.
   - Add **swap 4 GB** (below) so a 4 GB machine does not crash; analyses are slower, not failed.
   - Keep **one worker process, one job at a time** (default). Do not scale the worker.
2. **No object storage bill**: leave `S3_*` empty. Uploads stay in the `storage` Docker volume; back it up with
   `backup-db.sh --storage`. Add Cloudflare R2 later only if disk fills (R2 has a free tier).
3. **LLM cost**: set the director to the cheapest provider and keep the mock fallback; the demo (`/play/demo`) costs
   nothing because the analysis ships with the web bundle. Never call an LLM in the playback loop (already a rule).
4. **No managed services**: Postgres and Redis run in containers on the same VPS (no separate database offer).
5. **Domain + TLS**: one domain (~€10/yr); Let's Encrypt via Caddy is free.
6. **E-mail**: use a free SMTP tier (e.g. OVH e-mail included with the domain, or Brevo free) for sign-in links.
7. **Backups**: nightly dump (cron) + occasional `scp` to your PC is free. Daily backup is included in the VPS; skip paid snapshots and Premium backup.

## 3. One-time server setup

```bash
# as root / sudo user on the new VPS
adduser deploy && usermod -aG sudo deploy        # then copy your SSH key to it
sed -i 's/^#\?PasswordAuthentication.*/PasswordAuthentication no/' /etc/ssh/sshd_config
sed -i 's/^#\?PermitRootLogin.*/PermitRootLogin no/' /etc/ssh/sshd_config && systemctl restart ssh

# firewall: only SSH, HTTP, HTTPS (+ UDP 443 for HTTP/3)
ufw allow 22/tcp && ufw allow 80/tcp && ufw allow 443/tcp && ufw allow 443/udp && ufw enable

# swap (essential on 4–8 GB)
fallocate -l 4G /swapfile && chmod 600 /swapfile && mkswap /swapfile && swapon /swapfile
echo '/swapfile none swap sw 0 0' >> /etc/fstab
echo 'vm.swappiness=10' > /etc/sysctl.d/99-swap.conf && sysctl --system

# Docker
curl -fsSL https://get.docker.com | sh
usermod -aG docker deploy && systemctl enable docker
apt-get install -y fail2ban unattended-upgrades
```

## 4. Application setup

Follow `infra/README.md` § Deploy steps 2, 4–8:

1. DNS: `A` record `DOMAIN → VPS IP` (and `AAAA` if IPv6). Wait for `dig +short <domain>`.
2. `git clone https://github.com/Tokiarivelo/-music-world.git ~/music-world`
3. `cp infra/.env.example infra/.env`, fill `DOMAIN`, `APP_ENV=production`,
   `POSTGRES_PASSWORD=$(openssl rand -hex 24)`, SMTP values, `META_API_KEY` and/or AWS values; `chmod 600 infra/.env`;
   `infra/scripts/check-env.sh` → `0 error(s)`.
4. From your machine: `DRY_RUN=1 DEPLOY_HOST=deploy@<ip> DEPLOY_DOMAIN=<domain> make deploy`, then without `DRY_RUN`.
   The first build takes ~15 min (torch CPU wheels + Demucs weights).
5. `crontab infra/cron/music-world.cron` (after setting `MW` and `MAILTO`).

## 5. Optional memory caps (small VPS)

Add to `infra/docker-compose.yml` so one service cannot starve the others (adjust to your RAM):

```yaml
  worker:   { mem_limit: 5g }      # Demucs peak; with 4 GB RAM use 3g and rely on swap
  api:      { mem_limit: 768m }
  postgres: { mem_limit: 512m }
  redis:    { mem_limit: 128m }
```

Lower the API workers from 2 to 1 (`--workers 1` in the `api` command) if RAM is under 4 GB.

## 6. Keep it cheap and healthy

- Disk: `infra/scripts/check-disk.sh` alerts at 85 %. After each deploy run `docker image prune -f` and
  `docker builder prune -f`. **Never** `docker volume prune` (deletes `pgdata`, `storage`, certificates).
- Log rotation is already 5 × 10 MB per container.
- Check usage monthly: `docker stats --no-stream`, `free -h`, `df -h`. If RAM is regularly > 85 %, upgrade one tier;
  if CPU is idle, you are on the right size.
- Backups: `infra/scripts/backup-db.sh --storage` nightly; `scp` the newest dump to your PC weekly.
- Monitoring: free UptimeRobot (or similar) on `https://<domain>/api/health`.

## 7. Verify (same as the `deploy-ovh` skill)

`curl -fsS https://<domain>/api/health` → ok; `/play/demo` plays; upload a short clip (expect a slower analysis on a
small VPS); Quest Browser **Enter VR** on the public URL.

## Memory on the VPS (8 GB)

- **Read the right number.** The OVH panel counts the Linux page cache as used RAM and shows ~100 %. The real figure is
  `free -h` → `available` (or `docker stats`). A healthy idle stack uses ~2.5 GB of 7.6 GB.
- **Swap file (done on the server, once):** 2 GB, `vm.swappiness=10`, as a safety net for an analysis peak.
  `fallocate -l 2G /swapfile; chmod 600 /swapfile; mkswap /swapfile; swapon /swapfile`, then
  `/swapfile none swap sw 0 0` in `/etc/fstab` and `vm.swappiness=10` in `/etc/sysctl.d/99-swap.conf`.
- **Worker:** `mem_limit: 3g` (+ 1 GB of swap) in `infra/docker-compose.yml`, `MALLOC_ARENA_MAX=2`, and the Demucs model
  is dropped after 10 idle minutes (`demucs_separator.unload_idle_model`, called every minute by the worker cron) and
  the heap is trimmed after each separation. The next analysis reloads the model (~10 s).
- Postgres uses ~40 MB: moving it to Neon would not save memory.
