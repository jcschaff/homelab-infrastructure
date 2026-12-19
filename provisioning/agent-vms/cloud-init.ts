// Cloud-init userdata generator for disposable AI-coding VMs.
//
// Ordering matters here. We install Tailscale and bring it up BEFORE
// configuring UFW to allow SSH only on tailscale0 — otherwise cloud-init
// would lock itself out before the tailnet interface exists.
//
// The Ubuntu 24.04 cloud image ships with a pre-existing `agent`-style
// group conflict (same gotcha as `admin` in the parent project), so we
// `groupdel` defensively in bootcmd.

export interface CloudInitOptions {
  username: string;          // local user (e.g. "agent")
  hostname: string;          // also used as Tailscale --hostname
  sshPublicKey: string;      // authorized_key for the local user
  tailscaleAuthKey: string;  // single-use pre-auth key (consumed on first boot)
  tailscaleTag?: string;     // e.g. "tag:ai-coding"
  // Whether to add the local user to the docker group. This is
  // root-equivalent inside the VM; only acceptable here because the VM
  // is the sandbox boundary and is disposable.
  dockerGroup: boolean;
}

export function generateUserdata(opts: CloudInitOptions): string {
  const tsTagFlag = opts.tailscaleTag
    ? ` --advertise-tags=${opts.tailscaleTag}`
    : "";
  const dockerGroupCmd = opts.dockerGroup
    ? `usermod -aG docker ${opts.username}`
    : `# docker group membership intentionally NOT granted to ${opts.username}`;

  return `#cloud-config
hostname: ${opts.hostname}
preserve_hostname: false
fqdn: ${opts.hostname}

bootcmd:
  - groupdel ${opts.username} 2>/dev/null || true

users:
  - name: ${opts.username}
    groups: sudo
    shell: /bin/bash
    sudo: ALL=(ALL) NOPASSWD:ALL
    lock_passwd: true
    ssh_authorized_keys:
      - ${opts.sshPublicKey}

ssh_pwauth: false
disable_root: true

package_update: true
package_upgrade: true

packages:
  - curl
  - wget
  - git
  - jq
  - ripgrep
  - fd-find
  - unzip
  - build-essential
  - ca-certificates
  - gnupg
  - lsb-release
  - tmux
  - htop
  - neovim
  - python3
  - python3-venv
  - python3-pip
  - pipx
  - ufw
  # Node.js + npm. Ubuntu noble packages them as separate apt packages
  # (nodejs alone does NOT pull in npm). Both are needed for the global
  # @anthropic-ai/claude-code install in runcmd below. Node 18.19 from
  # noble/universe satisfies Claude Code's >=18 requirement.
  - nodejs
  - npm
  # QEMU guest agent. Proxmox's 'qm guest exec/cmd ...' commands depend
  # on this; without it, the host cannot peek inside the VM to run
  # diagnostics (e.g. cloud-init status, ufw status) when SSH is broken.
  # The Pulumi VM resource sets agent.enabled=true which tells Proxmox
  # the VM advertises the agent; this package provides the daemon inside
  # the guest.
  - qemu-guest-agent

write_files:
  - path: /etc/ssh/sshd_config.d/99-ai-coding.conf
    permissions: '0644'
    owner: root:root
    content: |
      PasswordAuthentication no
      PermitRootLogin no
      KbdInteractiveAuthentication no
      ChallengeResponseAuthentication no
      # Restrict sshd to the tailscale0 interface once it exists.
      # If tailscale0 is not yet up at sshd start, sshd will retry
      # binding via systemd's Restart=on-failure, OR you can leave
      # the ListenAddress lines commented and rely on UFW alone.
      # ListenAddress 0.0.0.0  # commented; UFW restricts ingress
  - path: /usr/local/sbin/lockdown-firewall.sh
    permissions: '0755'
    owner: root:root
    content: |
      #!/bin/bash
      # Phase 1: lock UFW down with deny-incoming defaults BEFORE installing
      # anything else, so SSH is not reachable on the lab interface during
      # the multi-minute cloud-init install window. The SSH allow rule for
      # tailscale0 is added by open-ssh-on-tailscale.sh once tailscale is
      # up (we cannot add it here because tailscale0 does not exist yet).
      set -euo pipefail
      ufw --force reset
      ufw default deny incoming
      ufw default allow outgoing
      ufw --force enable
  - path: /usr/local/sbin/open-ssh-on-tailscale.sh
    permissions: '0755'
    owner: root:root
    content: |
      #!/bin/bash
      # Phase 2: add the tailscale0 SSH allow rule. Must run AFTER
      # tailscale up has brought up the tailscale0 interface, otherwise
      # ufw's interface check rejects the rule.
      set -euo pipefail
      ufw allow in on tailscale0 to any port 22 proto tcp
      ufw reload

runcmd:
  # --- QEMU guest agent (start early so the host can introspect even
  #     while later runcmd steps are still working) ---------------------
  - systemctl enable --now qemu-guest-agent

  # --- Firewall PHASE 1: lock down deny-incoming immediately, BEFORE
  #     installing anything. SSH on the lab interface is blocked from
  #     here onward. Outgoing is allowed so apt, curl, Tailscale install,
  #     etc. all still work. The tailscale0 SSH allow rule is added in
  #     PHASE 2 at the end of runcmd. -------------------------------------
  - /usr/local/sbin/lockdown-firewall.sh

  # --- Container runtime --------------------------------------------------
  - curl -fsSL https://get.docker.com | sh
  - systemctl enable --now docker
  - ${dockerGroupCmd}

  # --- pnpm (Node + npm came from the apt packages: list above) ---------
  - npm install -g pnpm

  # --- GitHub CLI --------------------------------------------------------
  - |
    curl -fsSL https://cli.github.com/packages/githubcli-archive-keyring.gpg \
      | dd of=/usr/share/keyrings/githubcli-archive-keyring.gpg
    chmod 644 /usr/share/keyrings/githubcli-archive-keyring.gpg
    echo "deb [arch=$(dpkg --print-architecture) signed-by=/usr/share/keyrings/githubcli-archive-keyring.gpg] https://cli.github.com/packages stable main" \
      > /etc/apt/sources.list.d/github-cli.list
    apt-get update -y
    apt-get install -y gh

  # --- Tailscale (install + bring up BEFORE firewall) --------------------
  - curl -fsSL https://tailscale.com/install.sh | sh
  - |
    tailscale up \
      --authkey='${opts.tailscaleAuthKey}' \
      --hostname='${opts.hostname}' \
      --accept-dns=true${tsTagFlag}

  # --- AI coding tools (auth happens on first use) ----------------------
  # Wrapped in 'set -e' so install failures surface in the cloud-init log
  # instead of silently letting the next step run on a half-broken box.
  # (cloud-init runcmd does NOT abort on per-line failures by default;
  # only this block aborts -- later steps like the firewall still run.)
  - |
    set -e
    npm install -g @anthropic-ai/claude-code
    sudo -u ${opts.username} bash -lc 'curl -fsSL https://opencode.ai/install | bash'
    sudo -u ${opts.username} bash -lc 'pipx ensurepath && pipx install aider-chat'
  # TODO: Codex CLI install path is unstable — add a confirmed command
  #       here if/when you settle on a preferred CLI.

  # --- Firewall PHASE 2: now that tailscale0 exists, add the rule that
  #     actually lets your Mac SSH in over the tailnet. UFW was already
  #     denying all incoming from PHASE 1; this opens just port 22 on
  #     the tailscale0 interface. -----------------------------------------
  - /usr/local/sbin/open-ssh-on-tailscale.sh

final_message: |
  AI-coding VM ${opts.hostname} ready.
  SSH (over Tailscale): ssh ${opts.username}@${opts.hostname}
`;
}
