# 0009 Disposable AI-coding VMs on Tailscale

**Date:** May 2026 · **Rationale status:** recorded

## Context
AI coding agents run commands with wide permissions. The owner wanted them in a sandbox that is easy to create and throw away, reachable from his laptops wherever they were [V, I].

## Decisions
1. **One VM per agent workload**, created and destroyed by a separate Pulumi program with its own state [V].
2. **Reachable only over Tailscale:**
   - Pulumi mints a single-use, pre-authorized, tagged key per VM;
   - the VM joins the tailnet on first boot;
   - UFW allows SSH only on the Tailscale interface [V].
3. **"Disposable" means a short lifetime, not ephemeral state.** The owner noticed the word was ambiguous: the VMs must survive a proper shutdown and restart [V]. Tailscale's ephemeral nodes did not survive an overnight shutdown, so the keys were made non-ephemeral [V].
4. **The VM is the sandbox.** The agent user is in the `docker` group, which is root-equivalent, and that was accepted [V].
5. **Tools installed at first boot** (Docker, Node, Python, AI coding CLIs), not pinned [V]. That fits VMs meant to carry current tools [I].

## Consequences
- In December a VM was created and joined the tailnet within five minutes. SSH over Tailscale worked, and SSH on the management address timed out [H].
- Destroying a VM leaves an offline device entry in the tailnet, to be removed by hand (documented) [V, H].
- Node comes from the Ubuntu packages and is old (v18) for current CLI tools [H]. This is noted, not changed.
- The VMs share the flat management network with everything else ([0004](0004-flat-management-network.md)). Inside the lab, the host firewall is the only barrier [I].
