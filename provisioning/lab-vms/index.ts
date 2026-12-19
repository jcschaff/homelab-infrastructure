// Persistent lab VMs from site.yaml `lab_vms`.
//
// The original managed one VM (ailab) that was created by hand and later
// imported, so the original program never cloned anything. This version
// creates the VM from the template; the validation run is the first time this
// path is exercised.
//
// Stack config (encrypted, in the private site repo):
//   proxmoxApiToken  (secret)
//   ciPassword       (secret)  console password for the VM user
import * as pulumi from "@pulumi/pulumi";
import { site, sshPublicKey, proxmoxProvider, clonedVm } from "../lib/proxmox.ts";
import { labUserdata } from "./cloud-init.ts";

const s = site();
const cfg = new pulumi.Config();
const provider = proxmoxProvider(s, cfg);
const key = sshPublicKey(s);
const password = cfg.requireSecret("ciPassword");

const vms = s.lab_vms.map((v) => {
  const userdata = password.apply((pw) => labUserdata({ username: v.username, sshPublicKey: key, password: pw }));
  clonedVm(s, { ...v, description: "Lab VM (homelab-infrastructure reconstruction)" }, userdata, provider);
  return v;
});

export const labVms = vms.map((v) => ({ name: v.name, vmid: v.vmid, ip: v.ip, ssh: `ssh ${v.username}@${v.name}.${s.site.domain}` }));
