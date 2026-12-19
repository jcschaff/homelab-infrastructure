// Disposable AI-coding VMs from site.yaml `agent_vms`.
//
// "Disposable" means short-lived in human terms: create for a project, use for
// hours to weeks, then `pulumi destroy`. The VMs survive reboots and power
// loss. Each VM:
// - is a full clone of the cloud-init template;
// - joins the tailnet with its own single-use pre-auth key, minted by the
//   Tailscale provider during `pulumi up`;
// - is bootstrapped with Docker, Node, Python and AI coding CLIs.
// SSH is reachable only over Tailscale (UFW allows port 22 on tailscale0 only).
//
// Stack config (in the private site repo):
//   proxmoxApiToken          (secret)
//   tailscaleOauthClientId
//   tailscaleOauthClientSecret (secret)
import * as pulumi from "@pulumi/pulumi";
import * as tailscale from "@pulumi/tailscale";
import { agentVms } from "../../config/site.ts";
import { site, sshPublicKey, proxmoxProvider, clonedVm } from "../lib/proxmox.ts";
import { generateUserdata } from "./cloud-init.ts";

const s = site();
const a = s.agent_vms;
const stack = pulumi.getStack();
const cfg = new pulumi.Config();
const pve = proxmoxProvider(s, cfg);
const ts = new tailscale.Provider("tailscale", {
  oauthClientId: cfg.require("tailscaleOauthClientId"),
  oauthClientSecret: cfg.requireSecret("tailscaleOauthClientSecret"),
});
const key = sshPublicKey(s);

const vms = agentVms(s).map((spec) => {
  // ephemeral: false keeps the tailnet device entry while the VM is offline
  // (reboot-tolerant); destroy leaves a stale entry to delete in the admin UI.
  // recreateIfInvalid "never" stops Pulumi replacing the key (and so the VM)
  // because Tailscale reports a used key as invalid.
  const tsKey = new tailscale.TailnetKey(
    `${spec.name}-tskey`,
    {
      ephemeral: false,
      reusable: false,
      preauthorized: true,
      tags: [a.tailscale.tag],
      // Tailscale rejects parentheses, '=' and most punctuation here.
      description: `auth key for ${spec.name} stack ${stack}`,
      recreateIfInvalid: "never",
    },
    { provider: ts },
  );

  const userdata = tsKey.key.apply((authKey) =>
    generateUserdata({
      username: a.username,
      hostname: spec.name,
      sshPublicKey: key,
      tailscaleAuthKey: authKey,
      tailscaleTag: a.tailscale.tag,
      dockerGroup: a.docker_group,
    }),
  );

  clonedVm(
    s,
    { ...spec, cores: a.cores, memory_mb: a.memory_mb, disk_gb: a.disk_gb, datastore: a.datastore, description: `Disposable AI-coding VM (stack=${stack})` },
    userdata,
    pve,
  );
  return spec;
});

export const vmNames = vms.map((v) => v.name);
export const vmIds = vms.map((v) => v.vmid);
export const vmIps = vms.map((v) => v.ip);
// Tailscale hostnames match the VM names (MagicDNS).
export const sshTargets = vms.map((v) => `ssh ${a.username}@${v.name}`);
