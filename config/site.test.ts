import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse, stringify } from "yaml";
import { parseSite, srxDnsProxy, agentVms, dnsRecords, SiteError } from "./site.ts";

const exampleText = readFileSync(join(import.meta.dirname, "examples/site.example.yaml"), "utf8");
const example = () => parse(exampleText);
const check = (doc: unknown) => parseSite(stringify(doc));
const rejects = (mutate: (d: any) => void, msg: RegExp) => {
  const d = example();
  mutate(d);
  assert.throws(() => check(d), (e: Error) => e instanceof SiteError && msg.test(e.message));
};

test("the public example is valid", () => {
  assert.doesNotThrow(() => parseSite(exampleText));
});

test("new VMs may not reuse a protected (original) VMID", () => {
  rejects((d) => (d.lab_vms[0].vmid = 102), /VMID 102 is protected/);
  rejects((d) => (d.agent_vms.vmid_start = 200), /VMID 200 is protected/);
  rejects((d) => (d.proxmox.template.vmid = 9000), /VMID 9000 is protected/);
});

test("new VMs may not take a protected IP", () => {
  rejects((d) => (d.lab_vms[0].ip = d.proxmox.protected.ips[2]), /is protected/);
});

test("addresses must sit inside the mgmt CIDR", () => {
  rejects((d) => (d.lab_vms[0].ip = "172.30.110.5"), /outside the mgmt CIDR/);
  rejects((d) => ((d.agent_vms.ip_start = "172.30.100.254"), (d.agent_vms.count = 3)), /leaves the mgmt CIDR/);
});

test("duplicates are rejected", () => {
  rejects((d) => (d.lab_vms[0].ip = d.hosts[0].ip), /duplicate IP/);
  rejects((d) => (d.hosts[0].aliases = ["chat"]), /duplicate DNS name: chat/);
});

test("the AI platform must point at a lab VM", () => {
  rejects((d) => (d.ai_platform.vm = "nope"), /no lab VM named nope/);
});

test("type errors are reported", () => {
  rejects((d) => (d.network.mgmt.cidr = "not-a-cidr"), /network\.mgmt\.cidr/);
  rejects((d) => (d.network.wan.srx_wan_mac = "zz"), /srx_wan_mac/);
});

test("derived agent VMs", () => {
  assert.deepEqual(agentVms(check(example())), [{ name: "agent-r-0", vmid: 320, ip: "172.30.100.60" }]);
});

test("DNS records include hosts, aliases, lab VMs and AI aliases", () => {
  const recs = dnsRecords(check(example()));
  assert.ok(recs.some((r) => r.name === "ailab-r" && r.ip === "172.30.100.32"));
  assert.ok(recs.some((r) => r.name === "litellm" && r.ip === "172.30.100.32"));
});

test("SRX dns-proxy output keeps the original command shape", () => {
  const out = srxDnsProxy(check(example()));
  assert.ok(out.includes("set system services dns dns-proxy interface ge-0/0/1.100"));
  assert.ok(out.includes("set system services dns dns-proxy cache proxmox.lab.example inet 172.30.100.10"));
  assert.ok(out.includes("set system services dns dns-proxy default-domain * forwarders 8.8.8.8"));
});
