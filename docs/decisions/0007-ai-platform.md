# 0007 AI platform on Docker Compose, with a gateway and observability from day one

**Date:** April 2026 · **Rationale status:** recorded

## Context
The AI work needed:
- one place to send requests to local and cloud models;
- a record of what was sent and returned;
- a few supporting services.

The owner knows Kubernetes well [V].

## Decisions
1. **Docker Compose on one VM, not Kubernetes.** Langfuse ships as a self-contained Compose stack, and a single node gains nothing from an orchestrator [V].
2. **LiteLLM as the only entry point for model calls, and Langfuse v3 for traces, from the start** [V]. Every client talks to the gateway, never to a model directly.
3. **Caddy routing by hostname, HTTP only.** The routing doubled as practice with DNS and reverse proxies. TLS was deferred [V].
4. **Deployment:** a git-based deploy script was written on 04-26 [V]. In practice the stack was deployed by copying files: the VM's stack directory is not a git checkout [H, I].

## Consequences
- 11 containers for a stack that recorded 71 traces and 64 gateway calls, all in April [H]. The observability infrastructure dwarfed its traffic.
- Image tags floated (`latest`, `main`). The reconstruction pins them to the versions found running. Two of them (MinIO) can no longer be pulled from public registries, so the stack as it ran cannot be rebuilt from public sources alone [H].
- Lessons recorded at the time [V]:
  - Langfuse silently drops traces when its worker is not running;
  - a container does not see a bind-mounted file that `git pull` replaced, until it is restarted.
- Two of the deployed defects surfaced only in December, when the stack and its clients were run from scratch [H]: a required remote-Ollama setting, and the MCP agent's missing API key.
