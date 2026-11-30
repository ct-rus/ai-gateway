#!/usr/bin/env python3
"""Print a personal `cherrystudio://providers/api-keys` link for one colleague.

The API key is read from the CT_CHERRY_API_KEY environment variable or, when it is
unset, from a hidden prompt. It is never taken from the command line, so it does not
land in shell history or in the process list.

  python3 -I tools/make-provider-link.py --id ct-ru --name "CT-RU AI" \
      --base-url https://GATEWAY.example/v1 --type openai

The link itself contains the key: send it only in a private message.
"""
from __future__ import annotations

import argparse
import base64
import getpass
import json
import os
import sys

# Provider types accepted by Cherry Studio 2.2.2 (src/renderer/types/provider.ts).
TYPES = [
    "openai", "openai-response", "anthropic", "gemini", "azure-openai", "vertexai",
    "mistral", "aws-bedrock", "vertex-anthropic", "new-api", "gateway", "ollama",
]


def encode(payload: dict) -> str:
    """Base64 in Cherry's own URL alphabet.

    providersImport.ts maps `_` back to `+` and `-` back to `/` before decoding. That is
    the reverse of RFC 4648 base64url, so `base64.urlsafe_b64encode` would corrupt the data.
    """
    raw = json.dumps(payload, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    return base64.b64encode(raw).decode("ascii").replace("+", "_").replace("/", "-").rstrip("=")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--id", required=True, help="provider id inside Cherry, e.g. ct-ru (same for everyone)")
    parser.add_argument("--name", help="display name shown in Cherry")
    parser.add_argument("--base-url", required=True, help="gateway URL, https://...")
    parser.add_argument("--type", choices=TYPES, help="provider type; Cherry defaults to an OpenAI-compatible one")
    args = parser.parse_args()

    if not args.base_url.startswith("https://"):
        sys.exit("make-provider-link: --base-url must start with https://")
    key = os.environ.get("CT_CHERRY_API_KEY") or getpass.getpass("API key (input hidden): ")
    key = key.strip()
    if not key:
        sys.exit("make-provider-link: empty API key")

    payload = {"id": args.id, "baseUrl": args.base_url, "apiKey": key}
    if args.name:
        payload["name"] = args.name
    if args.type:
        payload["type"] = args.type
    print(f"cherrystudio://providers/api-keys?v=1&data={encode(payload)}")


if __name__ == "__main__":
    main()
