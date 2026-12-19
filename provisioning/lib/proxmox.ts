// Shared by the Pulumi projects: site loading, the Proxmox provider, and the
// cloned-VM resource. The VM shape follows the original programs (2026-04/05);
// differences are listed in docs/reconstruction-changes.md.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import * as pulumi from "@pulumi/pulumi";
import * as proxmox from "@muhlba91/pulumi-proxmoxve";
import { loadSite, type Site } from "../../config/site.ts";
import { siteDir } from "../../tools/lib/sitedir.ts";

export function site(): Site {
  const dir = siteDir();
  if (!dir) throw new Error("no site directory: run via tools/pulumi (sets HOMELAB_SITE_DIR)");
  return loadSite(dir); // includes the protected-VMID/IP checks
}

export function sshPublicKey(s: Site): string {
  return readFileSync(s.ssh_public_key_file.replace(/^~(?=\/)/, homedir()), "utf8").trim();
}

/** Explicit provider: endpoint from site.yaml, API token from encrypted stack config. */
export function proxmoxProvider(s: Site, cfg: pulumi.Config): proxmox.Provider {
  return new proxmox.Provider("pve", {
    endpoint: s.proxmox.api_endpoint,
    insecure: s.proxmox.insecure_tls,
    apiToken: cfg.requireSecret("proxmoxApiToken"),
    // Snippet upload goes over SSH to the node (ssh-agent key), as in the original.
    ssh: { agent: true, username: s.proxmox.ssh_user },
  });
}

export type VmSpec = {
  name: string;
  vmid: number;
  ip: string;
  cores: number;
  memory_mb: number;
  disk_gb: number;
  datastore: string;
  description?: string;
};

/**
 * Uploads cloud-init user data as a snippet, then full-clones the template.
 * Returns the VM.
 */
export function clonedVm(s: Site, spec: VmSpec, userdata: pulumi.Input<string>, provider: proxmox.Provider) {
  const snippetName = `${spec.name}-userdata.yaml`;
  const snippet = new proxmox.FileLegacy(
    `${spec.name}-userdata`,
    {
      contentType: "snippets",
      datastoreId: s.proxmox.snippets_datastore,
      nodeName: s.proxmox.node,
      overwrite: true,
      sourceRaw: { data: userdata, fileName: snippetName },
    },
    { provider },
  );

  const bits = s.network.mgmt.cidr.split("/")[1];
  return new proxmox.VmLegacy(
    spec.name,
    {
      name: spec.name,
      description: spec.description,
      nodeName: s.proxmox.node,
      vmId: spec.vmid,
      clone: { vmId: s.proxmox.template.vmid, full: true },
      cpu: { cores: spec.cores, type: "host", flags: [] },
      memory: { dedicated: spec.memory_mb },
      disks: [
        { datastoreId: spec.datastore, interface: "scsi0", size: spec.disk_gb, discard: "on", fileFormat: "raw" },
      ],
      networkDevices: [{ bridge: s.proxmox.bridge, model: "virtio" }],
      initialization: {
        datastoreId: spec.datastore,
        interface: "ide2",
        userDataFileId: `${s.proxmox.snippets_datastore}:snippets/${snippetName}`,
        ipConfigs: [{ ipv4: { address: `${spec.ip}/${bits}`, gateway: s.network.mgmt.gateway } }],
        dns: { servers: [s.network.dns.server], domain: s.site.domain },
      },
      agent: { enabled: true },
      operatingSystem: { type: "l26" },
      serialDevices: [{}],
      vga: { type: "serial0" },
      // The provider's default cdrom (fileId "cdrom") makes QEMU refuse to
      // start; "none" gives a benign empty drive. Found in the original
      // agent-VM project (2026-05).
      cdrom: { fileId: "none" },
      started: true,
    },
    {
      provider,
      dependsOn: [snippet],
      // The provider re-reads computed defaults for these; suppress false drift.
      ignoreChanges: ["cdrom", "disks[0].speed"],
    },
  );
}
