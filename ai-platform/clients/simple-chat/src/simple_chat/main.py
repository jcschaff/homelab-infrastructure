"""Simple chat client that routes through the LiteLLM gateway.

Usage:
    uv run simple-chat                          # default model (llama3.2:3b)
    uv run simple-chat --model gpt-4o           # use OpenAI via gateway
    uv run simple-chat --model claude-sonnet    # use Anthropic via gateway
    uv run simple-chat --model qwen2.5:7b       # use local Qwen
"""

import argparse
import os
import sys
from typing import Any

from openai import OpenAI


def get_client() -> OpenAI:
    # LITELLM_URL: gateway root, e.g. http://litellm.lab.example (with or without /v1).
    url = os.environ.get("LITELLM_URL")
    api_key = os.environ.get("LITELLM_KEY", os.environ.get("LITELLM_MASTER_KEY"))
    if not url or not api_key:
        sys.exit("Set LITELLM_URL and LITELLM_KEY (or pass --url and --key).")
    return OpenAI(base_url=url.rstrip("/").removesuffix("/v1") + "/v1", api_key=api_key)


def chat(client: OpenAI, model: str) -> None:
    messages: list[Any] = []
    print(f"Chatting with {model} via LiteLLM gateway. Type 'quit' to exit.\n")

    while True:
        try:
            user_input = input("you> ").strip()
        except (EOFError, KeyboardInterrupt):
            print()
            break

        if not user_input or user_input.lower() in ("quit", "exit"):
            break

        messages.append({"role": "user", "content": user_input})

        try:
            response = client.chat.completions.create(
                model=model,
                messages=messages,
            )
            reply = response.choices[0].message.content or ""
            print(f"\n{model}> {reply}\n")
            messages.append({"role": "assistant", "content": reply})
        except Exception as e:
            print(f"\nError: {e}\n", file=sys.stderr)
            messages.pop()  # remove failed user message


def main() -> None:
    parser = argparse.ArgumentParser(description="Chat through LiteLLM gateway")
    parser.add_argument(
        "--model", default="llama3.2:3b", help="Model name as configured in LiteLLM"
    )
    parser.add_argument(
        "--url", default=None, help="LiteLLM gateway URL (default: $LITELLM_URL)"
    )
    parser.add_argument(
        "--key", default=None, help="LiteLLM API key"
    )
    args = parser.parse_args()

    if args.url:
        os.environ["LITELLM_URL"] = args.url
    if args.key:
        os.environ["LITELLM_KEY"] = args.key

    client = get_client()

    # Quick connection test
    try:
        models = client.models.list()
        available = [m.id for m in models.data]
        print(f"Connected. Available models: {', '.join(available)}\n")
    except Exception as e:
        print(f"Warning: could not list models ({e}). Continuing anyway.\n", file=sys.stderr)

    chat(client, args.model)


if __name__ == "__main__":
    main()
