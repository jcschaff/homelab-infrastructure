// Cloud-init user data for lab VMs (Ubuntu 24.04). Unchanged in substance from
// the original (2026-04):
// - The 'users' list format (cloud-init v25.3+).
// - bootcmd removes the pre-existing 'admin' group in the Ubuntu cloud image.
// - Docker is installed from get.docker.com.
//
// Known limitation (kept on purpose, see docs/reconstruction-changes.md): the
// console password is written in plain text into the Proxmox snippet. Planned
// fix: SSH-key-only access.

export function labUserdata(opts: { username: string; sshPublicKey: string; password: string }): string {
  return `#cloud-config
bootcmd:
  - groupdel ${opts.username} 2>/dev/null || true

users:
  - name: ${opts.username}
    groups: sudo
    shell: /bin/bash
    sudo: ALL=(ALL) NOPASSWD:ALL
    lock_passwd: false
    ssh_authorized_keys:
      - ${opts.sshPublicKey}

chpasswd:
  expire: false
  users:
    - name: ${opts.username}
      password: ${opts.password}
      type: text

package_update: true
package_upgrade: true

packages:
  - qemu-guest-agent

runcmd:
  - systemctl enable --now qemu-guest-agent
  - curl -fsSL https://get.docker.com | sh
  - usermod -aG docker ${opts.username}
  - systemctl enable docker
`;
}
