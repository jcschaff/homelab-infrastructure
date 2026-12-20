# Disposable AI-coding VM

Creates one or more VMs for AI coding agents. Each VM joins the tailnet with its own single-use key and accepts SSH only over Tailscale. Validated on 2026-12-19.

## Prerequisites
- **Tailscale admin console:**
  - the ACL defines `tagOwners` for the tag in `site.yaml` (`agent_vms.tailscale.tag`);
  - an OAuth client with the auth-keys write scope for that tag.
- **The Mac** is on the tailnet (`tailscale up`).
- **A Proxmox API token**, as in [lab-vm-and-ai-platform.md](lab-vm-and-ai-platform.md) §1, set for this stack:
  ```sh
  tools/pulumi agent-vms init
  printf %s "$tok" | tools/pulumi agent-vms config set --secret proxmoxApiToken
  tools/pulumi agent-vms config set tailscaleOauthClientId <client id>
  tools/pulumi agent-vms config set --secret tailscaleOauthClientSecret    # prompts
  ```

## Create
```sh
tools/pulumi agent-vms preview --diff   # expect: providers, one tailnet key, one snippet, one VM per agent VM
tools/pulumi agent-vms up               # 4 min 2 s on 2026-12-19
```
The VM joined the tailnet about a minute after `up` finished, and cloud-init finished a minute after that. Check over Tailscale (MagicDNS name):
```sh
ssh agent@<agent-vm> 'cloud-init status --wait; docker --version; node --version; claude --version'
```
SSH to the VM's management address should time out: UFW allows port 22 only on `tailscale0`.

## Remove
```sh
tools/pulumi agent-vms destroy          # 9 s
```
Then, in the Tailscale admin console:
- delete the VM's device entry, which stays as an offline device;
- delete the OAuth client if it was made for this run.
