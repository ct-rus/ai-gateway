#!/usr/bin/env python3
"""Validate the built pack: JSON, skill archives, guide self-containment, no secrets."""
from __future__ import annotations

import base64
import hashlib
import json
from html.parser import HTMLParser
import re
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
errors: list[str] = []


def check(condition: bool, message: str) -> None:
    print(("  ok   " if condition else "  FAIL ") + message)
    if not condition:
        errors.append(message)


config = json.loads((ROOT / "pack.config.json").read_text(encoding="utf-8"))
version = (ROOT / "VERSION").read_text(encoding="utf-8").strip()

print("JSON")
agents = json.loads((ROOT / "setup" / "agents.json").read_text(encoding="utf-8"))
manifest = json.loads((ROOT / "setup" / "pack-manifest.json").read_text(encoding="utf-8"))
check(isinstance(agents, list) and len(agents) > 0, f"setup/agents.json is a non-empty array ({len(agents)} agents)")
check(manifest["version"] == version, f"manifest version matches VERSION ({version})")
check(len({a['name'] for a in agents}) == len(agents), "agent names are unique")

print("Agent prompt files")
prompt = (ROOT / "setup" / "SETUP-PROMPT.md").read_text(encoding="utf-8")
files = sorted((ROOT / "setup" / "agents").glob("*.md"))
check(len(files) == len(agents), f"one file per agent ({len(files)})")
for index, agent in enumerate(agents, start=1):
    path = ROOT / "setup" / "agents" / f"{index:02d}-{agent['key']}.md"
    body = path.read_text(encoding="utf-8") if path.is_file() else ""
    expected = agent["instructions"].strip() + "\n\n## Навыки\n"
    expected += "Перед работой с Gmail прочитай {{SKILLS_DIR}}/ct-gmail/SKILL.md инструментом Read; скрипты бери из {{SKILLS_DIR}}/ct-gmail/scripts/."
    if agent["key"] == "crm-copilot":
        expected += "\nТолько для согласованного запасного пути через браузер прочитай {{SKILLS_DIR}}/ct-crm/SKILL.md инструментом Read; скрипты бери из {{SKILLS_DIR}}/ct-crm/scripts/."
    same = body == expected
    check(same, f"{path.name} preserves instructions and adds skill paths for «{agent['name']}»")
    check(path.name in prompt and agent["name"] in prompt, f"SETUP-PROMPT.md lists {path.name}")
check("{{SKILLS_DIR}}" in prompt and "{{VERSION}}" not in prompt and "{{AGENT_TABLE}}" not in prompt, "only the skill path placeholder remains")

crm_body = (ROOT / "setup/agents/01-crm-copilot.md").read_text(encoding="utf-8")
check(config["crmMcpUrl"] in crm_body and config["crmMcpUrl"] in prompt, "configured MCP URL reaches agent and setup prompt")
check("{{CRM_MCP_URL}}" not in crm_body and "{{CRM_MCP_URL}}" not in prompt, "MCP URL placeholders are resolved")
check(all(word in crm_body for word in ("crm_guide", "crm_read", "install_mcp_server", "явного подтверждения")), "CRM agent includes connection, reads and explicit write confirmation")

check(config["crmMcpName"] in crm_body and config["crmMcpName"] in prompt, "configured MCP name reaches agent and setup prompt")
check("{{CRM_MCP_NAME}}" not in crm_body and "{{CRM_MCP_NAME}}" not in prompt, "MCP name placeholders are resolved")
check(all(word in crm_body and word in prompt for word in ("crm_write", "Auto Approve", "Full Access")), "CRM write approval and mode restrictions are documented")

print("Skill archives")
for spec in config["skills"]:
    name = spec["name"]
    archive = ROOT / "dist" / config["bundleFolder"] / "skills" / f"{name}.zip"
    if not archive.is_file():
        check(not spec.get("required"), f"{name}.zip absent (optional skill)")
        continue
    with zipfile.ZipFile(archive) as bundle:
        names = bundle.namelist()
        check(bundle.testzip() is None, f"{name}.zip passes CRC check")
    tops = {n.split("/")[0] for n in names}
    check(tops == {name}, f"{name}.zip has the single top-level folder '{name}'")
    check(f"{name}/SKILL.md" in names, f"{name}.zip holds {name}/SKILL.md")
    check(sum(1 for n in names if n.lower().endswith("/skill.md")) == 1, f"{name}.zip holds exactly one SKILL.md")
    check(all("\\" not in n and not n.startswith("/") and ".." not in n.split("/") for n in names), f"{name}.zip uses safe forward-slash paths")

print("Guide")
guide = (ROOT / "guide.html").read_text(encoding="utf-8")
check("{{SKILLS_DIR}}" in guide and "{{VERSION}}" not in guide, "guide embeds the setup prompt")
class GuideAssets(HTMLParser):
    def __init__(self):
        super().__init__()
        self.images = []
        self.external = []

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == "img":
            self.images.append(attrs)
        elif tag in {"script", "link", "iframe", "source", "video", "audio", "embed", "object"}:
            if any(attrs.get(k) for k in ("src", "href", "data")):
                self.external.append(tag)

assets = GuideAssets()
assets.feed(guide)
check(not assets.external, f"guide.html loads no external scripts, styles or frames ({len(assets.external)} found)")
steps_path = ROOT / "screenshots" / "steps.json"
check(guide == (ROOT.parent / "docs/ru/cherry-studio/index.html").read_text(encoding="utf-8"), "published and bundled guides match")
steps = json.loads(steps_path.read_text(encoding="utf-8")) if steps_path.is_file() else []
references = {step["file"] for step in steps}
check(len(references) == len(steps) and len(steps) <= 5, "at most five unique screenshots")
for reference in sorted(references):
    path = (ROOT / reference).resolve()
    check(path.parent == (ROOT / "screenshots").resolve() and path.is_file(), f"screenshot exists: {reference}")
image_sources = [img.get("data-source", "") for img in assets.images]
check(set(image_sources) == references and len(image_sources) == len(references), "guide embeds each screenshot from the step map once")
for img in assets.images:
    reference = img.get("data-source", "")
    path = (ROOT / reference).resolve()
    src = img.get("src", "")
    try:
        data = base64.b64decode(src.removeprefix("data:image/png;base64,"), validate=True)
        valid = src.startswith("data:image/png;base64,") and path.parent == (ROOT / "screenshots").resolve() and path.is_file() and hashlib.sha256(data).digest() == hashlib.sha256(path.read_bytes()).digest()
    except (ValueError, OSError):
        valid = False
    check(valid and bool(img.get("alt")), f"embedded PNG matches source and has alt text: {reference}")
check(not re.search(r"@import|url\(", guide), "guide.html CSS has no @import / url()")
links = sorted(set(re.findall(r"""<a\b[^>]*\bhref\s*=\s*["']([^"']+)""", guide)))
outbound = [link for link in links if not link.startswith("#")]
allowed = {config["cherry"]["releaseUrl"], config.get("archiveUrl"), config.get("crmAgentConnectionsUrl")} - {None}
check(set(outbound) <= allowed and config["cherry"]["releaseUrl"] in outbound, f"outbound links are only Cherry release, archive and CRM agent connections ({outbound})")
anchors = set(re.findall(r'\bid="([^"]+)"', guide))
check(all(link[1:] in anchors for link in links if link.startswith("#")), "all in-page links resolve")

print("Secrets")
patterns = [r"sk-[A-Za-z0-9_-]{20,}", r"(?i)Bearer\s+[A-Za-z0-9._-]{20,}", r"-----BEGIN [A-Z ]*PRIVATE KEY-----", r"cherrystudio://providers/api-keys\?v=1&data=[A-Za-z0-9_-]{40,}"]
scanned = 0
for path in sorted(ROOT.rglob("*")):
    if not path.is_file() or "dist" in path.relative_to(ROOT).parts or path.suffix in {".zip", ".png"}:
        continue
    text = path.read_text(encoding="utf-8", errors="replace")
    scanned += 1
    for pattern in patterns:
        if re.search(pattern, text):
            check(False, f"{path.relative_to(ROOT)} matches secret pattern {pattern}")
check(True, f"scanned {scanned} text files for key/token/link patterns")

print("Bundle")
bundle_zip = ROOT / "dist" / f"{config['name']}-{version}.zip"
check(bundle_zip.is_file(), f"dist/{bundle_zip.name} exists")
if bundle_zip.is_file():
    with zipfile.ZipFile(bundle_zip) as bundle:
        names = set(bundle.namelist())
    top = config["bundleFolder"]
    for reference in sorted(references):
        check(f"{top}/{reference}" in names, f"bundle holds {reference}")
    for required in ("guide.html", "CHANGELOG.md", "setup/SETUP-PROMPT.md", "setup/agents.json", "skills/ct-gmail/SKILL.md", "skills/ct-crm/SKILL.md"):
        check(f"{top}/{required}" in names, f"bundle holds {top}/{required}")
    with zipfile.ZipFile(bundle_zip) as bundle:
        for path in files:
            member = f"{top}/setup/agents/{path.name}"
            check(member in names and bundle.read(member) == path.read_bytes(), f"bundle holds exact agent prompt {path.name}")

if errors:
    print(f"\nvalidate: {len(errors)} problem(s)")
    sys.exit(1)
print("\nvalidate: all checks passed")
