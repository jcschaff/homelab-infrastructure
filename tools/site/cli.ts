// Site config CLI.
//
//   site validate [--example]   validate the private site.yaml (or the public example)
//   site get <dotted.path>      print one value (scalars raw, others as JSON)
//   site env                    shell exports for scripts:  eval "$(npm run -s site -- env)"
//   site dns                    SRX dns-proxy set commands (review, then paste by hand)
//   site dir                    path of the private site repo
//
// --example uses config/examples/site.example.yaml; it is the only way to run
// without the private site repo.
import { join } from "node:path";
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import { parseSite, loadSite, srxDnsProxy, agentVms, fqdn, SiteError, type Site } from "../../config/site.ts";
import { REPO_ROOT, siteDir } from "../lib/sitedir.ts";

const args = process.argv.slice(2);
const example = args.includes("--example");
const [cmd, arg] = args.filter((a) => a !== "--example");

function die(msg: string): never {
  console.error(`site: ${msg}`);
  process.exit(2);
}

function load(): Site {
  try {
    if (example) {
      const f = join(REPO_ROOT, "config/examples/site.example.yaml");
      return parseSite(readFileSync(f, "utf8"), f);
    }
    const dir = siteDir();
    if (!dir) die("no site directory (set HOMELAB_SITE_DIR or run `npm run setup -- <dir>`), or pass --example");
    return loadSite(dir);
  } catch (e) {
    if (e instanceof SiteError) die(e.message);
    throw e;
  }
}

const shq = (v: unknown) => `'${String(v).replaceAll("'", `'\\''`)}'`;

function env(s: Site): string[] {
  const host = (role: string) => s.hosts.find((h) => h.role === role);
  const vars: Record<string, unknown> = {
    LAB_DOMAIN: s.site.domain,
    LAB_MGMT_CIDR: s.network.mgmt.cidr,
    LAB_WAN_CIDR: s.network.wan.cidr,
    LAB_SRX_WAN_MAC: s.network.wan.srx_wan_mac ?? "",
    LAB_DNS_SERVER: s.network.dns.server,
    LAB_SRX_IP: host("srx")?.ip ?? "",
    LAB_EX_IP: host("ex")?.ip ?? "",
    LAB_PROXMOX_IP: host("proxmox")?.ip ?? "",
    LAB_PROXMOX_FQDN: host("proxmox") ? fqdn(s, host("proxmox")!.name) : "",
    LAB_PROXMOX_SSH_USER: s.proxmox.ssh_user,
    LAB_IDRAC_IP: host("idrac")?.ip ?? "",
    LAB_IDRAC_USER: s.idrac.user,
    LAB_TEMPLATE_VMID: s.proxmox.template.vmid,
    LAB_TEMPLATE_NAME: s.proxmox.template.name,
    LAB_TEMPLATE_STORAGE: s.proxmox.template.storage,
    LAB_TEMPLATE_IMAGE_URL: s.proxmox.template.image_url,
    LAB_BRIDGE: s.proxmox.bridge,
    LAB_PROTECTED_VMIDS: s.proxmox.protected.vmids.join(" "),
    LAB_SRX_TTY: s.consoles.srx.tty,
    LAB_SRX_BAUD: s.consoles.srx.baud,
    LAB_EX_TTY: s.consoles.ex.tty,
    LAB_EX_BAUD: s.consoles.ex.baud,
    LAB_VM_IPS: [...s.hosts.filter((h) => h.role === "vm").map((h) => h.ip), ...s.lab_vms.map((v) => v.ip), ...agentVms(s).map((a) => a.ip)].join(" "),
  };
  // One line per host for the ops scripts: role|name|ip|ssh_user
  vars.LAB_HOSTS = [
    ...s.hosts.map((h) => [h.role, h.name, h.ip, h.ssh_user ?? ""].join("|")),
    ...s.lab_vms.map((v) => ["vm", v.name, v.ip, v.username].join("|")),
  ].join("\n");
  return Object.entries(vars).map(([k, v]) => `export ${k}=${shq(v)}`);
}

function get(s: Site, path: string): unknown {
  let cur: unknown = s;
  for (const k of path.split(".")) {
    if (cur === null || typeof cur !== "object" || !(k in cur)) die(`no such key: ${path}`);
    cur = (cur as Record<string, unknown>)[k];
  }
  return cur;
}

switch (cmd) {
  case "validate": {
    const s = load();
    const key = s.ssh_public_key_file.replace(/^~(?=\/)/, homedir());
    if (!example) {
      try {
        readFileSync(key);
      } catch {
        die(`ssh_public_key_file not readable: ${s.ssh_public_key_file}`);
      }
    }
    console.error(`site: ok (${s.hosts.length} hosts, ${s.lab_vms.length} lab VMs, ${s.agent_vms.count} agent VMs)`);
    break;
  }
  case "get": {
    if (!arg) die("usage: site get <dotted.path>");
    const v = get(load(), arg);
    console.log(typeof v === "object" ? JSON.stringify(v, null, 2) : String(v));
    break;
  }
  case "env":
    console.log(env(load()).join("\n"));
    break;
  case "dir": {
    const dir = siteDir();
    if (!dir) die("no site directory");
    console.log(dir);
    break;
  }
  case "dns":
    console.log(srxDnsProxy(load()).join("\n"));
    break;
  default:
    die("usage: site validate|get <path>|env|dns|dir  [--example]");
}
