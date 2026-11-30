#!/usr/bin/env python3
"""Build the CT-RU Cherry Studio pack (stdlib only; run through build.sh / build.ps1).

Reads pack.config.json, snapshots the agents JSON and the skill folders from their
source locations, and generates everything a colleague needs:

  setup/agents.json            canonical copy of the agents source
  setup/agents/NN-<key>.md     full instructions loaded by each agent at conversation start
  setup/SETUP-PROMPT.md        the message pasted into Cherry Assistant
  setup/pack-manifest.json     what exactly was packed (hashes, versions)
  skills/<name>.zip            installable through Cherry's "local import"
  guide.html                   self-contained guide (macOS / Windows)
  dist/CT-RU-Cherry/           the folder that is handed to colleagues
  dist/ct-ru-cherry-pack-<version>.zip

Nothing is installed into Cherry Studio and the source folders are only read.
"""
from __future__ import annotations

import base64
import hashlib
import html
import json
import os
import re
import shutil
import sys
import zipfile
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent.parent
SKIP_NAMES = {".DS_Store", "Thumbs.db", "__pycache__", "node_modules", ".git"}
# Fixed timestamp: the same input always produces byte-identical archives.
ZIP_DATE = (2026, 1, 1, 0, 0, 0)
SECRET_PATTERNS = [
    (re.compile(r"sk-[A-Za-z0-9_-]{20,}"), "API key (sk-...)"),
    (re.compile(r"(?i)\bBearer\s+[A-Za-z0-9._-]{20,}"), "bearer token"),
    (re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----"), "private key"),
    (re.compile(r"(?i)\b(password|passwd|пароль)\s*[:=]\s*\S{6,}"), "password assignment"),
    (re.compile(r"\bAIza[0-9A-Za-z_-]{30,}"), "Google API key"),
    (re.compile(r"\bgh[pousr]_[A-Za-z0-9]{30,}"), "GitHub token"),
]


def fail(message: str) -> "None":
    print(f"build: ERROR: {message}", file=sys.stderr)
    sys.exit(1)


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def scan_secrets(label: str, text: str) -> None:
    for pattern, kind in SECRET_PATTERNS:
        match = pattern.search(text)
        if match:
            fail(f"{label}: looks like a {kind} near offset {match.start()}; the pack must not contain secrets")


def frontmatter(skill_md: str) -> dict:
    match = re.match(r"^---\r?\n(.*?)\r?\n---", skill_md, re.S)
    if not match:
        return {}
    data = {}
    for line in match.group(1).splitlines():
        key, sep, value = line.partition(":")
        if sep and not line.startswith((" ", "\t")):
            data[key.strip()] = value.strip().strip("'\"")
    return data


def write(path: Path, text: str) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(text, encoding="utf-8", newline="\n")


def zip_tree(source: Path, archive: Path, top: str) -> list[str]:
    """Zip `source` so the archive holds exactly one top-level folder `top`.

    Cherry derives the installed folder name from the directory that holds SKILL.md
    (src/main/utils/markdownParser.ts, parseSkillMetadata -> path.basename), so SKILL.md
    must sit at `<top>/SKILL.md`, never at the archive root.
    """
    names: list[str] = []
    files = (
        path
        for path in source.rglob("*")
        if path.is_file() and not path.is_symlink() and not (set(path.relative_to(source).parts) & SKIP_NAMES)
        and not any(part.startswith(".") for part in path.relative_to(source).parts)
    )
    archive.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(archive, "w", zipfile.ZIP_DEFLATED) as bundle:
        for path in sorted(files, key=lambda entry: entry.relative_to(source).as_posix()):
            name = f"{top}/{path.relative_to(source).as_posix()}"
            info = zipfile.ZipInfo(name, ZIP_DATE)
            info.create_system = 3
            info.compress_type = zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            bundle.writestr(info, path.read_bytes())
            names.append(name)
    return names


def build_skills(config: dict, manifest: dict) -> dict[str, dict]:
    source_root = ROOT / Path(config["sources"]["skillsDir"])
    out_dir = ROOT / "dist" / config["bundleFolder"] / "skills"
    if out_dir.exists():
        shutil.rmtree(out_dir)
    built: dict[str, dict] = {}
    for spec in config["skills"]:
        name = spec["name"]
        source = source_root / name
        skill_md = source / "SKILL.md"
        if not skill_md.is_file():
            if spec.get("required"):
                fail(f"required skill is missing: {skill_md}")
            print(f"build: optional skill '{name}' is absent, skipped")
            manifest["skills"].append({"name": name, "included": False})
            continue
        for path in sorted(source.rglob("*")):
            if path.is_file() and path.suffix.lower() in {".md", ".js", ".mjs", ".json", ".txt", ".sh", ".py"}:
                scan_secrets(f"skill {name}/{path.relative_to(source)}", path.read_text(encoding="utf-8", errors="replace"))
        meta = frontmatter(skill_md.read_text(encoding="utf-8"))
        if meta.get("name") and meta["name"] != name:
            fail(f"skill folder '{name}' declares name '{meta['name']}' in SKILL.md; they must match")
        destination = out_dir / name
        shutil.copytree(source, destination, ignore=shutil.ignore_patterns(*SKIP_NAMES, ".*"), symlinks=False)
        archive = out_dir / f"{name}.zip"
        names = zip_tree(destination, archive, name)
        folded = [n.casefold() for n in names]
        if len(set(folded)) != len(folded):
            fail(f"skill {name}: file names differ only by case, Cherry rejects such archives")
        built[name] = {"version": meta.get("version", ""), "files": len(names), "spec": spec}
        manifest["skills"].append(
            {
                "name": name,
                "included": True,
                "version": meta.get("version", ""),
                "files": len(names),
                "zip": f"skills/{name}.zip",
                "sha256": sha256(archive.read_bytes()),
            }
        )
        print(f"build: skills/{name}.zip ({len(names)} files, version {meta.get('version') or 'n/a'})")
    return built


def agent_skills(agent: dict, skills: dict[str, dict]) -> list[str]:
    result = []
    for name, info in skills.items():
        targets = info["spec"]["agents"]
        if targets == "*" or agent["key"] in targets:
            result.append(name)
    return result


def render(template: str, values: dict[str, str]) -> str:
    def replace(match: "re.Match[str]") -> str:
        key = match.group(1)
        if key not in values:
            fail(f"template placeholder {{{{{key}}}}} has no value")
        return values[key]

    return re.sub(r"\{\{([A-Z0-9_]+)\}\}", replace, template)


def main() -> None:
    config = json.loads((ROOT / "pack.config.json").read_text(encoding="utf-8"))
    version = (ROOT / "VERSION").read_text(encoding="utf-8").strip()
    policy = config["policy"]

    agents_source = ROOT / config["sources"]["agentsJson"]
    if not agents_source.is_file():
        fail(f"agents file not found: {agents_source}")
    raw = agents_source.read_bytes()
    agents = json.loads(raw)
    crm_mcp_url = config["crmMcpUrl"]
    if not isinstance(crm_mcp_url, str):
        fail("crmMcpUrl must be an HTTPS URL")
    url = urlsplit(crm_mcp_url)
    if url.scheme != "https" or not url.hostname or url.username or url.password or url.query or url.fragment:
        fail("crmMcpUrl must be an HTTPS URL without credentials, query or fragment")
    crm_mcp_name = config["crmMcpName"]
    if not isinstance(crm_mcp_name, str) or not crm_mcp_name.strip() or len(crm_mcp_name) > 100:
        fail("crmMcpName must be a non-empty name up to 100 characters")
    crm_environment = {"crm-dev.ctcrm.net": "Dev", "crm.ctcrm.net": "Prod"}.get(url.hostname, "среда по адресу")
    for agent in agents:
        agent["instructions"] = agent["instructions"].replace("{{CRM_MCP_URL}}", crm_mcp_url).replace("{{CRM_MCP_NAME}}", crm_mcp_name)
    raw = (json.dumps(agents, ensure_ascii=False, indent=2) + "\n").encode("utf-8")
    if not isinstance(agents, list) or not agents:
        fail("agents JSON must be a non-empty array")
    seen = set()
    for agent in agents:
        for field in ("key", "name", "description", "instructions", "avatar"):
            if not isinstance(agent.get(field), str) or not agent[field].strip():
                fail(f"agent {agent.get('key') or agent.get('name')}: field '{field}' is missing or empty")
        if agent["name"] in seen:
            fail(f"duplicate agent name: {agent['name']}")
        seen.add(agent["name"])
        scan_secrets(f"agent {agent['key']}", agent["instructions"])

    manifest = {
        "pack": config["name"],
        "version": version,
        "cherryTestedVersion": config["cherry"]["testedVersion"],
        "agentsSource": agents_source.name,
        "agentsSha256": sha256(raw),
        "agents": [],
        "skills": [],
    }

    dist = ROOT / "dist"
    bundle = dist / config["bundleFolder"]
    if bundle.exists():
        shutil.rmtree(bundle)
    skills = build_skills(config, manifest)

    setup = ROOT / "setup"
    if setup.exists():
        shutil.rmtree(setup)
    (setup / "agents").mkdir(parents=True)
    (setup / "agents.json").write_bytes(raw)

    table = ["| № | Файл | name | description |", "| --- | --- | --- | --- |"]
    settings_rows, test_rows = [], []
    tests = config.get("testPrompts", {})
    for index, agent in enumerate(agents, start=1):
        file_name = f"{index:02d}-{agent['key']}.md"
        skill_lines = [f"Перед работой с Gmail прочитай {{{{SKILLS_DIR}}}}/{name}/SKILL.md инструментом Read; скрипты бери из {{{{SKILLS_DIR}}}}/{name}/scripts/." if name == "ct-gmail" else f"Только для согласованного запасного пути через браузер прочитай {{{{SKILLS_DIR}}}}/{name}/SKILL.md инструментом Read; скрипты бери из {{{{SKILLS_DIR}}}}/{name}/scripts/." for name in agent_skills(agent, skills)]
        body = agent["instructions"].strip() + "\n\n## Навыки\n" + "\n".join(skill_lines)
        write(setup / "agents" / file_name, body)
        table.append(
            "| {n} | `{f}` | {name} | {desc} |".format(
                n=index,
                f=file_name,
                name=agent["name"],
                desc=agent.get("setupPromptDescription", agent["description"]).replace("|", "/"),
            )
        )
        off = ["Управление компьютером"]
        if not agent.get("needs_browser"):
            off.append("Браузер")
        if not agent.get("needs_shell"):
            off.append(policy["shellToolLabelRu"])
        if not agent.get("needs_web_search"):
            off.append(policy["webSearchToolLabelRu"])
        on = agent_skills(agent, skills)
        manifest["agents"].append(
            {
                "key": agent["key"],
                "name": agent["name"],
                "file": f"setup/agents/{file_name}",
                "chars": len(body),
                "sha256": sha256(body.encode("utf-8")),
                "disabledTools": [policy["computerToolId"]]
                + ([] if agent.get("needs_shell") else [policy["shellToolId"]])
                + ([] if agent.get("needs_web_search") else [policy["webSearchToolId"]])
                + ([] if agent.get("needs_browser") else [policy["browserToolId"]]),
                "skills": on,
            }
        )
        esc = html.escape
        settings_rows.append(
            "<tr><td class=\"ava\">{a}</td><td><b>{n}</b></td><td>{off}</td><td>{on}</td></tr>".format(
                a=esc(agent["avatar"]),
                n=esc(agent["name"]),
                off=" ".join(f"<span class=\"chip off\">{esc(x)}</span>" for x in off) or "—",
                on=" ".join(f"<span class=\"chip on\">{esc(x)}</span>" for x in on) or "—",
            )
        )
        test_rows.append(
            "<div class=\"test\"><div class=\"test-h\"><span class=\"ava\">{a}</span><b>{n}</b></div>"
            "<p class=\"muted\">{d}</p><blockquote>{t}</blockquote></div>".format(
                a=esc(agent["avatar"]),
                n=esc(agent["name"]),
                d=esc(agent["description"]),
                t=esc(tests.get(agent["key"], "Привет! Расскажи коротко, чем ты можешь мне помочь.")),
            )
        )

    prompt = render(
        (ROOT / "templates" / "SETUP-PROMPT.template.md").read_text(encoding="utf-8"),
        {"VERSION": version, "AGENT_TABLE": "\n".join(table), "SKILLS_DIR": "{{SKILLS_DIR}}", "CRM_MCP_URL": crm_mcp_url, "CRM_ENVIRONMENT": crm_environment, "CRM_MCP_NAME": crm_mcp_name},
    )
    write(setup / "SETUP-PROMPT.md", prompt)
    write(setup / "pack-manifest.json", json.dumps(manifest, ensure_ascii=False, indent=2) + "\n")

    skill_items = "".join(
        "<li><code>skills/{n}.zip</code>{v}{opt}</li>".format(
            n=html.escape(name),
            v=f" · версия {html.escape(info['version'])}" if info["version"] else "",
            opt=" — нужен агенту «CRM-помощник»" if info["spec"]["agents"] != "*" else " — нужен всем агентам",
        )
        for name, info in skills.items()
    )
    guide = render(
        (ROOT / "templates" / "guide.template.html").read_text(encoding="utf-8"),
        {
            "VERSION": html.escape(version),
            "CRM_MCP_URL": html.escape(crm_mcp_url),
            "CRM_MCP_NAME": html.escape(crm_mcp_name),
            "CRM_ENVIRONMENT": html.escape(crm_environment),
            "CHERRY_VERSION": html.escape(config["cherry"]["testedVersion"]),
            "ARCHIVE_URL": html.escape(config.get("archiveUrl", config["cherry"]["releaseUrl"])),
            "CRM_AGENT_CONNECTIONS_URL": html.escape(config.get("crmAgentConnectionsUrl", crm_mcp_url)),
            "CHERRY_RELEASE_URL": html.escape(config["cherry"]["releaseUrl"]),
            "AGENT_COUNT": str(len(agents)),
            "SKILL_ITEMS": skill_items,
            "SETTINGS_ROWS": "\n".join(settings_rows),
            "TEST_CARDS": "\n".join(test_rows),
            "SETUP_PROMPT": html.escape(prompt),
            "PERMISSION_MODE": html.escape(policy["permissionModeLabelRu"]),
            "REPLY_LANGUAGE": html.escape(policy["replyLanguage"]),
            "SHELL_LABEL": html.escape(policy["shellToolLabelRu"]),
            "ASSISTANT_ROWS": "\n".join(
                "<tr><th scope=\"row\">{}</th><td>{}</td><td>{}</td></tr>".format(
                    html.escape(agent["name"]), html.escape(agent["description"]),
                    ", ".join(agent_skills(agent, skills)),
                ) for agent in agents
            ),
        },
    )
    write(ROOT / "guide.html", guide)

    # Colleague-facing bundle: a folder with a stable name plus one archive of it.
    shutil.copy2(ROOT / "guide.html", bundle / "guide.html")
    shutil.copy2(ROOT / "CHANGELOG.md", bundle / "CHANGELOG.md")
    shutil.copytree(setup, bundle / "setup")
    write(ROOT.parent / "docs/ru/cherry-studio/index.html", guide)
    # Screenshots are embedded only when selected in screenshots/steps.json.
    archive = dist / f"{config['name']}-{version}.zip"
    zip_tree(bundle, archive, config["bundleFolder"])

    print(f"build: {len(agents)} agents, {len(skills)} skill archive(s), version {version}")
    print(f"build: {archive.relative_to(ROOT)} ({archive.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    os.chdir(ROOT)
    main()
