# 0006 Provisioning: by hand, then Terraform, then Pulumi; cloud-init, no configuration management

**Date:** April 2026 · **Rationale status:** recalled and recorded

## Context
The first VMs (containerlab, NemoClaw, and the first AI platform VM) were created by hand in the Proxmox UI [V, R]. Hand-written cloud-init for the AI VM was error-prone, and that prompted Terraform on 04-05 [V]. The owner raised Ansible, cloud-init and ephemeral VMs as options on 04-17 [V].

## Decisions
1. **Terraform (bpg/proxmox) for the AI VM** on 04-05. **Replaced by Pulumi in TypeScript** on 04-16/17, using the same provider underneath, bridged [V]. The owner wanted typed, CDK-style abstractions [R].
2. **The existing VM was imported into Pulumi, not recreated** [V]. The original Pulumi program never created a VM from the template.
3. **cloud-init only, no configuration management.** The owner judged it simpler and a good fit for short-lived VMs [R]. Software for each VM (Docker, and later the whole AI-coding toolchain) went into cloud-init [V].
4. **Pulumi state in a local file backend with an empty passphrase.** The reasoning recorded at the time was that this was fine "as long as we don't commit secrets" [V].
5. **The two hand-made VMs stayed out of IaC** [V].

## Consequences
- Long-lived VMs got no convergence after first boot, so they drift from their definitions [I].
- The create-from-template path was first exercised in December 2026: it created a VM in under four minutes [H].
- **Reconstruction changes** (see [reconstruction-changes.md](../reconstruction-changes.md)):
  - Pulumi state and encrypted stack configuration moved into a private repository;
  - a real passphrase from the macOS Keychain;
  - all values from `site.yaml`.
- In hindsight, Terraform lasted under two weeks. The move to Pulumi cost little because both drive the same provider [I].
