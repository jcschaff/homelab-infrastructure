// Site configuration: schema, loading and derived values.
// The single source for every deployment-specific value. Real values live in
// the private site repo ($HOMELAB_SITE_DIR/site.yaml); the public repo ships
// only config/examples/site.example.yaml with synthetic values.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { z } from "zod";
import { ipToInt, intToIp, inCidr } from "./ipv4.ts";

const name = z.string().regex(/^[a-z][a-z0-9-]*$/, "lowercase name: letters, digits, dashes");
const vmid = z.number().int().min(100).max(999_999_999);
const ipv4 = z.ipv4();
const cidr = z.cidrv4();
const vlanId = z.number().int().min(1).max(4094);

const vmSize = {
  cores: z.number().int().min(1),
  memory_mb: z.number().int().min(512),
  disk_gb: z.number().int().min(4),
  datastore: z.string().min(1),
  username: name,
};

export const SiteSchema = z
  .object({
    site: z.object({ name, domain: z.hostname() }),
    network: z.object({
      wan: z.object({ cidr, srx_wan_mac: z.mac().optional() }).describe("home LAN side of the SRX"),
      mgmt: z.object({ vlan_id: vlanId, cidr, gateway: ipv4 }),
      vlans: z.array(z.object({ name, vlan_id: vlanId, cidr })).default([]).describe("other VLANs; may be defined but unused"),
      srx: z.object({ trunk_interface: z.string().min(1) }).describe("sub-interfaces are <trunk>.<vlan_id>"),
      dns: z.object({ server: ipv4, upstream: z.array(ipv4).min(1) }),
    }),
    hosts: z
      .array(
        z.object({
          name,
          ip: ipv4,
          role: z.enum(["srx", "ex", "proxmox", "idrac", "vm", "workstation"]),
          aliases: z.array(name).default([]),
          ssh_user: z.string().min(1).optional().describe("used by the ops scripts (shutdown)"),
          note: z.string().optional(),
        }),
      )
      .describe("devices and manually created VMs; one DNS record each (plus aliases)"),
    proxmox: z.object({
      node: z.string().min(1),
      api_endpoint: z.url(),
      insecure_tls: z.boolean().describe("true for the default self-signed certificate"),
      ssh_user: z.string().min(1),
      bridge: z.string().min(1),
      snippets_datastore: z.string().min(1).describe("datastore with the 'snippets' content type, for cloud-init user data"),
      template: z.object({ vmid, name, storage: z.string().min(1), image_url: z.url() }),
      protected: z
        .object({ vmids: z.array(vmid), ips: z.array(ipv4) })
        .describe("original VMs: no tool may create, change or destroy these"),
    }),
    ssh_public_key_file: z.string().min(1),
    lab_vms: z.array(z.object({ name, vmid, ip: ipv4, ...vmSize })).default([]),
    agent_vms: z.object({
      name_prefix: name,
      count: z.number().int().min(0).max(20),
      vmid_start: vmid,
      ip_start: ipv4,
      ...vmSize,
      tailscale: z.object({ tag: z.string().regex(/^tag:[a-z0-9-]+$/) }),
      docker_group: z.boolean(),
    }),
    idrac: z.object({ user: z.string().min(1) }),
    consoles: z.object({
      srx: z.object({ tty: z.string().min(1), baud: z.number().int() }),
      ex: z.object({ tty: z.string().min(1), baud: z.number().int() }),
    }),
    ai_platform: z.object({
      vm: name.describe("name of the lab VM that runs the stack"),
      aliases: z.array(name).describe("hostnames Caddy routes on (litellm, langfuse, ...)"),
      remote_ollama: z.object({ base_url: z.url() }).nullable(),
    }),
  });

export type Site = z.infer<typeof SiteSchema>;

/** Cross-field rules; run only after the schema itself has passed. */
export function crossCheck(s: Site): string[] {
  const problems: string[] = [];
  const issue = (path: (string | number)[], message: string) => problems.push(`${message}\n  → at ${path.join(".")}`);
  const mgmt = s.network.mgmt.cidr;

  if (!inCidr(s.network.mgmt.gateway, mgmt)) issue(["network", "mgmt", "gateway"], "gateway outside the mgmt CIDR");
  s.hosts.forEach((h, i) => {
    if (!inCidr(h.ip, mgmt)) issue(["hosts", i, "ip"], `${h.name}: outside the mgmt CIDR`);
  });
  s.lab_vms.forEach((v, i) => {
    if (!inCidr(v.ip, mgmt)) issue(["lab_vms", i, "ip"], `${v.name}: outside the mgmt CIDR`);
  });
  const agentIps = range(s.agent_vms.ip_start, s.agent_vms.count);
  if (agentIps.some((ip) => !inCidr(ip, mgmt))) issue(["agent_vms", "ip_start"], "agent IP range leaves the mgmt CIDR");

  // Uniqueness: names (records), IPs (hosts, VMs), VMIDs.
  const names = [...s.hosts.flatMap((h) => [h.name, ...h.aliases]), ...s.lab_vms.map((v) => v.name), ...s.ai_platform.aliases];
  for (const d of dupes(names)) issue(["hosts"], `duplicate DNS name: ${d}`);
  const ips = [...s.hosts.map((h) => h.ip), ...s.lab_vms.map((v) => v.ip), ...agentIps];
  for (const d of dupes(ips)) issue(["hosts"], `duplicate IP: ${d}`);
  const vmids = [s.proxmox.template.vmid, ...s.lab_vms.map((v) => v.vmid), ...range(s.agent_vms.vmid_start, s.agent_vms.count)];
  for (const d of dupes(vmids)) issue(["lab_vms"], `duplicate VMID: ${d}`);

  // Protection of the original VMs.
  const pv = new Set(s.proxmox.protected.vmids);
  const pi = new Set(s.proxmox.protected.ips);
  for (const id of vmids) if (pv.has(id)) issue(["proxmox", "protected"], `VMID ${id} is protected (original VM)`);
  for (const ip of [...s.lab_vms.map((v) => v.ip), ...agentIps]) {
    if (pi.has(ip)) issue(["proxmox", "protected"], `IP ${ip} is protected (original VM)`);
  }

  if (!s.lab_vms.some((v) => v.name === s.ai_platform.vm)) issue(["ai_platform", "vm"], `no lab VM named ${s.ai_platform.vm}`);
  return problems;
}

function range(start: number, count: number): number[];
function range(start: string, count: number): string[];
function range(start: number | string, count: number): (number | string)[] {
  if (typeof start === "number") return Array.from({ length: count }, (_, i) => start + i);
  const base = ipToInt(start);
  return Array.from({ length: count }, (_, i) => intToIp(base + i));
}

function dupes<T>(xs: T[]): T[] {
  const seen = new Set<T>();
  const d = new Set<T>();
  for (const x of xs) (seen.has(x) ? d : seen).add(x);
  return [...d];
}

// ---------- loading ----------

export class SiteError extends Error {}

export function parseSite(yamlText: string, source = "site.yaml"): Site {
  const r = SiteSchema.safeParse(parse(yamlText));
  if (!r.success) throw new SiteError(`${source} is invalid:\n${z.prettifyError(r.error)}`);
  const problems = crossCheck(r.data);
  if (problems.length) throw new SiteError(`${source} is invalid:\n${problems.map((p) => `✖ ${p}`).join("\n")}`);
  return r.data;
}

export function loadSite(dir: string): Site {
  const f = join(dir, "site.yaml");
  if (!existsSync(f)) throw new SiteError(`${f} not found (start from config/examples/site.example.yaml)`);
  return parseSite(readFileSync(f, "utf8"), f);
}

// ---------- derived values ----------

export const fqdn = (s: Site, host: string) => `${host}.${s.site.domain}`;

export function agentVms(s: Site) {
  const a = s.agent_vms;
  const ips = range(a.ip_start, a.count);
  return ips.map((ip, i) => ({ name: `${a.name_prefix}-${i}`, vmid: a.vmid_start + i, ip }));
}

export function dnsRecords(s: Site): { name: string; ip: string }[] {
  const recs = [
    ...s.hosts.flatMap((h) => [h.name, ...h.aliases].map((n) => ({ name: n, ip: h.ip }))),
    ...s.lab_vms.map((v) => ({ name: v.name, ip: v.ip })),
  ];
  const ai = s.lab_vms.find((v) => v.name === s.ai_platform.vm);
  if (ai) recs.push(...s.ai_platform.aliases.map((n) => ({ name: n, ip: ai.ip })));
  return recs;
}

/** SRX dns-proxy `set` commands. Output is reviewed and pasted by hand. */
export function srxDnsProxy(s: Site): string[] {
  const t = s.network.srx.trunk_interface;
  const vlans = [s.network.mgmt.vlan_id, ...s.network.vlans.map((v) => v.vlan_id)];
  return [
    "# Generated from site.yaml. Review, then paste in configuration mode and commit.",
    "# Note: static-host-mapping is not served to clients; dns-proxy cache entries are.",
    ...vlans.map((v) => `set system services dns dns-proxy interface ${t}.${v}`),
    ...dnsRecords(s).map((r) => `set system services dns dns-proxy cache ${fqdn(s, r.name)} inet ${r.ip}`),
    ...s.network.dns.upstream.map((u) => `set system services dns dns-proxy default-domain * forwarders ${u}`),
  ];
}
