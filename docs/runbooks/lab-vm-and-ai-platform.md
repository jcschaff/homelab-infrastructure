# Lab VM and AI platform

Creates the cloud-init template, a lab VM, and the AI platform on it, then removes them. This is how the reconstruction was validated on 2026-12-19. The original VMs are listed as protected in `site.yaml`, and the code refuses to touch them.

## 1. Proxmox API token
Create a short-lived token and put it straight into the encrypted stack configuration:
```sh
tools/pulumi lab-vms init
tok=$(ssh root@<proxmox> "pveum user token add root@pam recon --privsep 0 --expire $(date -v+12H +%s) --output-format json" \
  | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d["full-tokenid"]+"="+d["value"])')
printf %s "$tok" | tools/pulumi lab-vms config set --secret proxmoxApiToken
tools/pulumi lab-vms config set --secret ciPassword      # VM console password; prompts
unset tok
```
The token has broad rights (privilege separation off), which is why it expires. A least-privilege role is proposed, not implemented.

## 2. Template
```sh
provisioning/template/run.sh
```
It uses the cloud image already on the host if there is one, and refuses a protected VMID. To check, run `qm config <vmid>` on the host: the output shows `template: 1`.

## 3. Lab VM
```sh
tools/pulumi lab-vms preview --diff     # expect: provider, one snippet, one VM per lab_vms entry
tools/pulumi lab-vms up                 # 3 min 42 s on 2026-12-19
ssh admin@<lab-vm> 'cloud-init status --wait; docker --version'   # about 2 min more
```

## 4. AI platform
```sh
rsync -a --exclude .venv --exclude __pycache__ --exclude clients ai-platform/ admin@<lab-vm>:ai-platform/
```

**MinIO images.** They can no longer be pulled from public registries, so copy them from a host that has them:
```sh
ssh admin@<old-vm> 'docker save minio/minio:latest minio/mc:latest' | ssh admin@<lab-vm> 'docker load'
```

Then, on the VM:
1. `cd ai-platform && scripts/bootstrap.sh`. The first run creates `.env` with random secrets and stops.
2. Edit `.env`: set `LAB_DOMAIN`, and `REMOTE_OLLAMA_BASE_URL` if a remote Ollama is available (empty means none).
3. `scripts/bootstrap.sh` again. It pulls the pinned images (several GB), waits for the health checks, and pulls `llama3.2:3b`.
4. `scripts/healthcheck.sh`.

The external checks in `healthcheck.sh` go through lab DNS. If the DNS aliases still point at another VM, check this VM's reverse proxy directly from the Mac:
```sh
curl --resolve litellm.<domain>:80:<lab-vm> http://litellm.<domain>/health/liveliness
```
Langfuse tracing needs an account and API keys created in its UI; bootstrap prints the steps.

**Pull failures.** A registry error during bootstrap (a 502 from Docker Hub on 2026-12-19) is usually transient. Running bootstrap again continues.

**Ollama refuses a model that fits.** Ollama 0.20.2 compares the model's size with *free* memory, not counting the page cache. After large downloads, drop the cache and retry:
```sh
echo 1 | sudo tee /proc/sys/vm/drop_caches
```

## 5. Clients (from the Mac)
```sh
cd ai-platform/clients
uv sync --all-packages      # plain `uv sync` at the workspace root does not install the members' commands
LITELLM_URL=http://litellm.<domain> LITELLM_KEY=<key from .env> uv run simple-chat
```
`mcp-agent` also needs `TAVILY_API_KEY` for its web-search tool.

## 6. Remove
```sh
tools/pulumi lab-vms destroy            # 22 s; Pulumi also removes the snippet
ssh root@<proxmox> 'qm destroy <template-vmid> --purge'
ssh root@<proxmox> 'pveum user token remove root@pam recon'
```
Then compare `qm list` with the list from before. Keep the Pulumi state: it is the record of what ran.
