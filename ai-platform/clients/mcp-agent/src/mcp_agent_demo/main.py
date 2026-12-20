"""MCP-driven agent demo using pydantic-ai, routed via LiteLLM.

Tools come from MCP servers — the agent doesn't know or care that they're
MCP under the hood. Add more servers in `make_mcp_servers()` to expand
the agent's capabilities (filesystem, git, fetch, etc.).

MCP servers are installed as project dependencies (see pyproject.toml)
and spawned via `sys.executable -m <module>` so they share this venv.

Usage:
    mcp-agent                                              # interactive (default: claude-sonnet)
    mcp-agent --model llama3.3:70b                         # use the remote Ollama laptop
    mcp-agent --ask "What's new in pydantic-ai this week?" # single question
"""

import argparse
import asyncio
import os
import sys
from typing import Any

from mcp.client.stdio import get_default_environment
from pydantic_ai import Agent
from pydantic_ai.mcp import MCPServerStdio
from pydantic_ai.models.openai import OpenAIChatModel
from pydantic_ai.providers.openai import OpenAIProvider

SYSTEM_PROMPT = """\
You are a research assistant with access to MCP (Model Context Protocol) tools.
You can search the web for current information not in your training data, and
look up the current time / convert between timezones.
When you use search results in your answer, cite the URL of the source. Be concise.
"""


def make_model(model_name: str) -> OpenAIChatModel:
    # LITELLM_URL: gateway root, e.g. http://litellm.lab.example (with or without /v1).
    url = os.environ.get("LITELLM_URL")
    api_key = os.environ.get("LITELLM_KEY", os.environ.get("LITELLM_MASTER_KEY"))
    if not url or not api_key:
        sys.exit("Set LITELLM_URL and LITELLM_KEY.")
    base_url = url.rstrip("/").removesuffix("/v1") + "/v1"
    provider = OpenAIProvider(base_url=base_url, api_key=api_key)
    return OpenAIChatModel(model_name, provider=provider)


def make_mcp_servers() -> list[MCPServerStdio]:
    """MCP servers exposed to the agent. Add more here to extend capability.

    `sys.executable` ensures servers run in the same venv as this agent,
    so each server lives as a regular project dependency in pyproject.toml.
    """
    return [
        # Tavily-backed web search. MCP starts servers with a minimal environment
        # (get_default_environment), so the key must be passed explicitly.
        MCPServerStdio(
            sys.executable,
            ["-m", "mcp_server_tavily"],
            env={
                **get_default_environment(),
                "TAVILY_API_KEY": os.environ.get("TAVILY_API_KEY", ""),
            },
        ),
        # Current time + timezone conversions.
        MCPServerStdio(sys.executable, ["-m", "mcp_server_time"]),
    ]


def make_agent(model_name: str) -> Agent:
    return Agent(
        make_model(model_name),
        system_prompt=SYSTEM_PROMPT,
        toolsets=make_mcp_servers(),
    )


async def run_once(model_name: str, prompt: str) -> None:
    agent = make_agent(model_name)
    async with agent:
        result = await agent.run(prompt)
    print(result.output)


async def run_interactive(model_name: str) -> None:
    agent = make_agent(model_name)
    print(f"MCP Agent (model: {model_name}). Type 'quit' to exit.\n")
    async with agent:
        history: list[Any] = []
        while True:
            try:
                user_input = input("you> ").strip()
            except (EOFError, KeyboardInterrupt):
                print()
                break
            if not user_input or user_input.lower() in ("quit", "exit"):
                break
            result = await agent.run(user_input, message_history=history)
            print(f"\n{model_name}> {result.output}\n")
            history = result.all_messages()


def cli() -> None:
    parser = argparse.ArgumentParser(description="MCP-driven agent via LiteLLM")
    parser.add_argument("--model", default="claude-sonnet", help="LLM model (default: claude-sonnet)")
    parser.add_argument("--ask", help="Single question (non-interactive)")
    args = parser.parse_args()

    if args.ask:
        asyncio.run(run_once(args.model, args.ask))
    else:
        asyncio.run(run_interactive(args.model))


if __name__ == "__main__":
    cli()
