# GitHub configuration: secrets, variables and the server `.env`

On every deploy (tag `v*` on main, see `docs/deploy-ovh-domain-ssh-ci.md`) the workflow `.github/workflows/deploy.yml`
rebuilds the server's `infra/.env` from GitHub, so **GitHub is the source of truth**: edit a value there, push a tag,
the server follows. Nothing is typed on the server any more (a hand edit of `infra/.env` is overwritten at the next
deploy).

How it works: `infra/scripts/render-env.sh` walks every variable of `infra/.env.example`. For each name it takes the
**secret** of that name, else the **variable** of that name, else the **default** of `.env.example`. The file is
uploaded to `~/music-world/infra/.env` (mode 600, atomic), then `check-env.sh` validates it on the server and stops the
deploy on errors. Adding a variable to `.env.example` needs no workflow change: just create the secret or variable.

## 1. Where to create them

Repository → Settings → Environments → `production` (create it once) → **Environment secrets** and
**Environment variables**. Or with `gh` (see § 4).

- **Secret**: anything sensitive (keys, passwords, tokens). Masked in logs, never readable again.
- **Variable**: plain configuration (domain, model names, limits). Readable and editable in the UI.
- Same name as a variable of `.env.example`, nothing else to do. A name not set anywhere keeps the `.env.example`
  default.

## 2. Deployment access (secrets, not written to `.env`)

| Secret | Value |
|---|---|
| `DEPLOY_SSH_KEY` | private key of the CI (`ssh-keygen -t ed25519 -N "" -f ~/.ssh/ci_deploy`, public part in the server's `authorized_keys`) |
| `DEPLOY_HOST` | `ubuntu@139.99.107.175` |
| `DEPLOY_KNOWN_HOSTS` | `ssh-keyscan -t ed25519 139.99.107.175` |
| `DEPLOY_DOMAIN` | `melodiscape.cloud` (used to check `/api/ready` after the deploy) |

## 3. Application configuration

**Required** (`check-env.sh` fails without them):

| Name | Kind | Value |
|---|---|---|
| `DOMAIN` | variable | `melodiscape.cloud` |
| `APP_ENV` | variable | `production` (the default of `.env.example`, set it anyway) |
| `POSTGRES_PASSWORD` | secret | `openssl rand -hex 24` (16+ characters) |
| `PUBLIC_BASE_URL` | variable | `https://melodiscape.cloud` (Google redirect URI: `<url>/oauth/callback/google`) |
| `AUTH_GOOGLE_ID` | secret | Google OAuth client id |
| `AUTH_GOOGLE_SECRET` | secret | Google OAuth client secret |
| `AUTH_SECRET` | secret | `openssl rand -base64 32` |
| `AUTH_INTERNAL_SECRET` | secret | `openssl rand -hex 32` (32+ characters) |

**Optional, by feature** (empty keeps the default behaviour):

| Names | Kind | Effect when set |
|---|---|---|
| `S3_ENDPOINT`, `S3_REGION`, `S3_BUCKET` | variables | Cloudflare R2 bucket (`https://<account-id>.r2.cloudflarestorage.com`, `auto`). All five `S3_*` or none |
| `S3_ACCESS_KEY`, `S3_SECRET_KEY` | secrets | R2 API token |
| `META_API_KEY` | secret | Muse director and lyrics (`LLM_PROVIDER=muse`); without it the mock director answers |
| `LLM_PROVIDER` | variable | `muse` (default), `bedrock` or `mock` |
| `AWS_REGION`, `BEDROCK_MODEL_ID`, `BEDROCK_SHAPE_MODEL_ID` | variables | Claude on Bedrock |
| `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_SESSION_TOKEN`, `AWS_BEARER_TOKEN_BEDROCK` | secrets | Bedrock credentials |
| `MODERATOR_EMAILS` | variable | comma-separated e-mails allowed on `/moderation` |
| `META_*_MODEL`, `META_SPEND_CAP_USD`, `DIRECTOR_*`, `*_RATE_LIMIT_PER_HOUR`, `LOG_LEVEL`, `API_DOCS`, … | variables | tuning; the `.env.example` default applies if unset |

**Cloudflare R2 (object storage).** The code has no R2-specific variable: R2 is used through the five generic `S3_*`
names (`apps/api/music_world/shared/object_store.py` builds one boto3 client for Garage and R2: path-style
addressing, checksums only when required, region `auto`). Setup:

1. Cloudflare dashboard → R2 → create a **private** bucket (`S3_BUCKET`).
2. R2 → Manage API tokens → create a token with *Object Read & Write* on that bucket → access key id and secret
   (`S3_ACCESS_KEY`, `S3_SECRET_KEY`, secrets).
3. `S3_ENDPOINT=https://<account-id>.r2.cloudflarestorage.com` (the account id is on the R2 overview page),
   `S3_REGION=auto` (variables).
4. All five or none: with none, uploads stay in the server's `storage` Docker volume (`check-env.sh` warns, and
   `/api/health` reports storage `not_configured`). Check after deploy: `/api/health` → storage ok.

Rules:

- Values must be on one line, without a trailing ` #` (Compose treats it as a comment).
- Never put a secret in a variable, and never echo a secret in a workflow step.
- Rotating a secret: change it in GitHub, then deploy (push a new tag, or Actions → deploy → Run workflow).

## 4. Push a local file with `make github-env` (recommended)

Fill `infra/.env.prod` (git-ignored through `.env.*`; same names as `infra/.env.example`, plus
`DEPLOY_HOST`, `DEPLOY_DOMAIN`, `DEPLOY_KNOWN_HOSTS`; `DEPLOY_SSH_KEY` is multi-line, set it with `gh secret set`
below). Then:

```bash
gh auth login                  # once; needs admin rights on the repository
DRY_RUN=1 make github-env      # preview: names and created / updated / unchanged, no value
make github-env               # push
```

`infra/scripts/push-github-env.sh` decides by name: secret if it contains `SECRET`, `PASSWORD`, `TOKEN`,
`ACCESS_KEY` or `API_KEY`, or is `AUTH_GOOGLE_ID` or `DEPLOY_*`; variable otherwise. It creates the environment if
missing, and is safe to rerun:

- a variable already equal on GitHub is skipped, a different one is updated;
- a secret cannot be read back, so its sha256 is kept in `.data/github-env-hashes-<env>` (git-ignored): unchanged is
  skipped, new or changed is sent; `FORCE=1` resends all secrets;
- empty values are skipped (the `.env.example` default applies), names not in `.env.example` are reported as typos
  and skipped, nothing is ever deleted on GitHub, no value is printed.

Options: `ENV_FILE=path`, `GH_ENV=production`, `DRY_RUN=1`, `FORCE=1`. Needs gh 2.31+ (`gh variable`); on Ubuntu the
distribution package is too old, install gh from the official apt repository (cli.github.com/packages).

## 5. By hand with the `gh` CLI

```bash
gh auth login
E=production
gh api -X PUT repos/Tokiarivelo/-music-world/environments/$E >/dev/null   # create the environment

# access
gh secret set DEPLOY_SSH_KEY --env $E < ~/.ssh/ci_deploy
gh secret set DEPLOY_HOST --env $E --body "ubuntu@139.99.107.175"
ssh-keyscan -t ed25519 139.99.107.175 | gh secret set DEPLOY_KNOWN_HOSTS --env $E
gh secret set DEPLOY_DOMAIN --env $E --body "melodiscape.cloud"

# application
gh variable set DOMAIN --env $E --body "melodiscape.cloud"
gh variable set APP_ENV --env $E --body "production"
gh variable set PUBLIC_BASE_URL --env $E --body "https://melodiscape.cloud"
openssl rand -hex 24 | gh secret set POSTGRES_PASSWORD --env $E
openssl rand -base64 32 | gh secret set AUTH_SECRET --env $E
openssl rand -hex 32 | gh secret set AUTH_INTERNAL_SECRET --env $E
gh secret set AUTH_GOOGLE_ID --env $E
gh secret set AUTH_GOOGLE_SECRET --env $E
gh secret set META_API_KEY --env $E            # optional

gh secret list --env $E; gh variable list --env $E   # names only
```

`gh secret set NAME --env $E` without `--body` prompts for the value (nothing stays in the shell history).

## 6. Checks

- Locally, without any real value: `SECRETS_JSON='{}' VARS_JSON='{"DOMAIN":"x"}' infra/scripts/render-env.sh /tmp/t.env`
  prints how many names come from secrets, variables and defaults (names only).
- In the workflow log: step "Render infra/.env…" lists the names taken from secrets and from variables; step "Deploy"
  runs `check-env.sh` on the server (`0 error(s)` expected).
- First deploy: the server still needs Docker and the clone in `~/music-world` (`infra/README.md` § Deploy steps 4).
  The `.env` is no longer written by hand.
