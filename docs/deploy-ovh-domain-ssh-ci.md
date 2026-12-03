# OVHcloud: DNS, SSH and CI deployment (melodiscape.cloud)

Complements `infra/README.md` § Deploy (runbook) and `docs/deploy-ovh-low-cost.md`. Nothing here has run yet.

## 0. Which IP? (read first)

OVHcloud sent a mail asking to point `melodiscape.cloud` to its **web hosting** (shared hosting): A `51.91.236.255`,
AAAA `2001:41d0:301::29`. Shared hosting cannot run Docker, Caddy, Postgres, Redis or the Demucs worker.

- App on a Public Cloud instance or VPS (Ubuntu 24.04, ≥ 4 vCPU / 8 GB RAM, ≥ 40 GB disk): use **the instance IP**,
  not the values of the mail.
- Static or PHP site on the shared hosting: use the values of the mail (the app will not run there).

## 1. DNS zone (OVH manager → Domain names → melodiscape.cloud → DNS zone)

| Type | Subdomain | Target |
|---|---|---|
| A | (empty) | instance IPv4 |
| AAAA | (empty, optional) | instance IPv6 |
| CNAME | `www` (optional) | `melodiscape.cloud.` |

1. Delete the old shared-hosting A and AAAA records so only one target remains.
2. Set the TTL to 300 s during setup.
3. Check: `dig +short melodiscape.cloud A` and `dig +short melodiscape.cloud AAAA`.
4. Keep the AAAA record only if the instance really answers on IPv6 (Let's Encrypt and clients may use it).
5. Firewall / security group: inbound 22, 80, 443/tcp and 443/udp (HTTP/3).
6. On the server, `infra/.env`: `DOMAIN=melodiscape.cloud`. Caddy then gets the Let's Encrypt certificate by itself
   once the DNS answers and port 80 is open.
7. `www` needs its own site block in `infra/Caddyfile` (not there today).

## 2. SSH

On your machine:

```bash
ssh-keygen -t ed25519 -C "music-world-deploy" -f ~/.ssh/mw_deploy
ssh-copy-id -i ~/.ssh/mw_deploy.pub ubuntu@<ip>
```

`~/.ssh/config`:

```
Host mw
  HostName melodiscape.cloud
  User ubuntu
  IdentityFile ~/.ssh/mw_deploy
```

Harden the server:

- `PasswordAuthentication no` and `PermitRootLogin no` in `/etc/ssh/sshd_config.d/`, then `sudo systemctl reload ssh`.
- `sudo ufw allow 22,80,443/tcp && sudo ufw allow 443/udp && sudo ufw enable`.
- `sudo apt install fail2ban`.
- The deploy user is in the `docker` group.

Manual deploy: `DEPLOY_HOST=mw DEPLOY_DOMAIN=melodiscape.cloud make deploy` (try `DRY_RUN=1` first).

## 3. CI deployment (GitHub Actions)

1. Dedicated CI key, no passphrase: `ssh-keygen -t ed25519 -f ci_deploy`. Append `ci_deploy.pub` to
   `~/.ssh/authorized_keys` on the server.
2. GitHub secrets and variables of the environment `production`: full list, `gh` commands and how the server's
   `infra/.env` is rebuilt from them in `docs/github-secrets-config.md`. Access secrets:
   - `DEPLOY_SSH_KEY`: the private key.
   - `DEPLOY_HOST`: `ubuntu@<ip>`.
   - `DEPLOY_KNOWN_HOSTS`: output of `ssh-keyscan -t ed25519 <ip>`.
   - `DEPLOY_DOMAIN`: `melodiscape.cloud`.
3. GitHub environment `production`, with required reviewers if a manual approval is wanted.
4. Workflow `.github/workflows/deploy.yml`. It runs when a tag `v*` is pushed on a commit of main (a tag on another
   branch is refused), or by hand from the Actions tab (`ref` = tag or sha, also used for a rollback). Merging to main
   alone does not deploy. Release: `git tag v1.0.0 && git push origin v1.0.0`. Reference version:

```yaml
name: deploy
on:
  push: { tags: ["v*"] }
  workflow_dispatch:
concurrency: deploy
jobs:
  deploy:
    runs-on: ubuntu-latest
    environment: production
    steps:
      - uses: actions/checkout@v4
        with: { fetch-depth: 0 }
      - run: |
          install -m700 -d ~/.ssh
          echo "${{ secrets.DEPLOY_SSH_KEY }}" > ~/.ssh/id_ed25519 && chmod 600 ~/.ssh/id_ed25519
          echo "${{ secrets.DEPLOY_KNOWN_HOSTS }}" > ~/.ssh/known_hosts
      - run: make deploy
        env:
          DEPLOY_HOST: ${{ secrets.DEPLOY_HOST }}
          DEPLOY_DOMAIN: ${{ secrets.DEPLOY_DOMAIN }}
          DEPLOY_REF: ${{ inputs.ref || github.sha }}
```

`infra/deploy.sh` checks out the commit on the server, runs `check-env`, builds, runs `up -d`, waits until every
service is `healthy` and calls `https://<domain>/api/ready`. On failure it prints the rollback command.

Notes:

- The server must be able to `git fetch` the repository (read-only deploy key, or a public repository).
- `infra/.env` lives only on the server and is never copied by the script.
- Rollback: `DEPLOY_REF=<previous sha> make deploy` (sha also in `~/music-world/.deploy-previous`).

## 4. Checklist

- [ ] DNS answers with the instance IP (`dig`).
- [ ] Ports 22, 80, 443/tcp, 443/udp open.
- [ ] SSH key login works, password login off.
- [ ] `infra/.env` filled, `infra/scripts/check-env.sh` prints `0 error(s)`.
- [ ] Manual `make deploy` works before enabling the CI.
- [ ] GitHub secrets and `production` environment set, workflow green.
- [ ] `https://melodiscape.cloud/api/health` ok, `/play/demo` plays, Enter VR works on the Quest.
