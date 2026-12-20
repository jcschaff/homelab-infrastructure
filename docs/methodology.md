# Methodology

How AI assistants were used: first to build the lab (February–May 2026), then to reconstruct and document it (December 2026). Evidence labels are as in [history.md](history.md).

## Sources for this page
- **The owner's prompts to the coding assistant:** about a thousand prompts across this lab and two related projects, all read for this page [V].
- **The notes the assistant wrote at the time** [M].
- **The original repositories and their git history** [V].
- **The owner's recollection** [R].

The full conversation transcripts were not kept: the tool deleted them after 30 days, by its default setting. Only the owner's side of each conversation survives, plus the assistant's notes. Nothing from these sources is published verbatim.

## Building the lab (2026)

### Tools and roles
- **Claude Code**, in the repositories, did almost all of the implementation [V]. It co-authored every commit: Claude Opus 4.6 until late April, Opus 4.7 afterwards.
  - It wrote the Terraform, Pulumi and shell code, the Compose stack, and the documentation.
  - It ran commands on the lab over SSH.
  - For the network devices, it supplied the Junos commands.
- **ChatGPT** was used for the initial planning conversation, for checking a research prompt, and once for a second opinion during a stuck debugging session [V, R].
- **Sessions in different repositories** occasionally passed work between each other: one session wrote a prompt for another [V].

### How the work was divided
- **The owner decided:** goals, scope, purchases, and every architectural choice recorded in [decisions](decisions/README.md). The owner also did all the physical work: cabling, consoles, drives and power.
- **The assistant proposed and implemented,** and the owner reviewed and corrected.
- **Network devices: a console loop.** The assistant proposed Junos commands, the owner entered them on the serial console and pasted the output back, and the assistant interpreted it [V]. The working firewall, switch, VLAN, NAT and DNS configuration took about four days (03-24 → 03-27) [V]. The device-specific surprises were found in that loop, not known in advance (see [lessons.md](lessons.md)).

### Patterns in the owner's direction
The prompts show recurring kinds of intervention [V, paraphrased]:
- **Checking the assistant's claims:**
  - asking whether prices were current or remembered from training data;
  - pointing out that its web searches were for the previous year;
  - asking for better research than keyword searches.
- **Raising the quality bar:**
  - asking whether strict linting and type checking would catch what the assistant missed, then requiring them;
  - noticing that the code used deprecated ("legacy") provider resources.
- **Preferring reproducibility to patching:**
  - asking to delete a hand-made VM and recreate it with infrastructure as code;
  - asking for permanent fixes and clean redeploys rather than in-place repairs.
- **Explicit settings:** the language, the state backend, importing rather than recreating the running VM, and the merge strategy.
- **Using one AI to check another:** a planning suggestion from one assistant was handed to the other with a request to research it and offer alternatives.

### What the method produced
- **Speed.** The server was bought two days after the planning conversation [V]. The network was working within four days of the first console session, and the AI stack, provisioning code and agent VMs followed in about seven weeks (04-04 → 05-20) [V].
- **Code that ran once.** Most of the code ran successfully on the machine it was written for, and was not run from a clean start again. When it was rerun in December, three defects in the original code surfaced (see [validation.md](validation.md)). All three were plausible-looking code that had never been exercised on the failing path.
- **Analysis bounded by what was looked at.** The April analysis of slow CPU inference considered NUMA placement, but not the memory population, which turned out to be the main limit [M, H].
- **Notes that need checking.** The hardware in December confirmed most of the assistant's notes from the time. Two could not be fully confirmed:
  - the note that the BIOS power-recovery setting was off in May: by December it was "Last", and when it changed is not recorded;
  - the note that the server survived the generator tests: the iDRAC log agrees for the Tuesdays it covers, but has a gap in mid-May.

  These notes are treated as useful but secondary evidence ([M]).

### AI assistance and learning
One goal of the lab was to learn networking, and Junos in particular [R]. The assistant already knew Junos well enough to write a working configuration with the owner. That made a structured course unnecessary to get going, and the owner never went back to one [R]. The goal was met operationally, but not as deep knowledge: routing beyond a single firewall was hardly explored [R].

The owner's intended pattern, from before AI tools, was to learn by doing and then encode what was learned in tooling he wrote himself [R]. For this lab, that meant automating the network build in a separate automation project of his. That second step never happened, and the project stayed a scaffold [V].

<!-- DRAFT (owner): placeholder wording, to be revised by the owner before publication. -->
> In the owner's words:
>
> Throughout my career, I have learned new technologies primarily by building things, working through implementation details, and eventually capturing what I learned in reusable software and automation. AI-assisted development has changed that process considerably. In building this lab, I was able to explore a much broader range of technologies and architectural alternatives than I would have attempted in the same amount of time. However, I also found that successfully deploying a technology was no longer necessarily accompanied by the same depth of understanding that I would have acquired through implementing it myself. Junos was a particularly good example of this. I accomplished my operational objectives without developing the level of proficiency I had originally envisioned. This experience suggests that when learning is itself an objective, rather than simply a means to an operational outcome, I need to be more deliberate about how I use AI assistance. The opportunity is not just to build things faster, but to use the time saved to investigate, experiment, challenge assumptions, and develop a deeper understanding of the systems being built.

## Reconstructing the lab (December 2026)
This repository was built with Claude Code (Claude Opus 5.5), under rules set at the start:
- **The originals are read-only evidence.** The original repositories were only read. Their history is not copied, and nothing is backdated. This repository's git history is the reconstruction's own.
- **Every claim carries its evidence.** Facts are labelled by source. Where the owner's recollection was needed, he was asked, and his answer is labelled [R]. The assistant's inferences are labelled [I], and gaps [?].
- **Public code, private values.** Real addresses, names and credentials live in a private repository. A leak guard (an allowlist of synthetic values, a private denylist, and secret scanning) checks every commit and push. During the work it caught several near-misses before they were committed. One slip, an abbreviated real address in a draft document, was found after an early local commit and removed from the unpublished history.
- **Changes to the original code are listed** with a reason each, in [reconstruction-changes.md](reconstruction-changes.md).
- **Hardware sessions followed written run sheets.** Every command that would create something on the server had a matching removal step, and the originals were protected in configuration. The owner did the physical steps and entered passwords. The assistant ran the rest over SSH and logged it.

The assistant also made mistakes during the reconstruction. They were disclosed in the session logs and fixed:
- **Two script defects found on the hardware:** a socket path too long for macOS, and arguments split by `ssh`.
- **One measurement disturbed by its own diagnostics:** a run overlapped another model load, and was repeated.
- **One command that killed its own SSH session:** a process match that was too broad.

The owner decides what is published, and nothing is pushed without his approval.
