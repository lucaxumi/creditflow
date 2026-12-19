#!/usr/bin/env python3
"""Validate the documentation baseline without external dependencies."""
import csv
import os
import re
import sys
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import unquote, urlsplit

ROOT = Path(__file__).resolve().parents[1]
DOCS = ROOT / "docs"
ERRORS = []


def check(condition, message):
    if not condition:
        ERRORS.append(message)


def read_csv(path):
    with path.open(encoding="utf-8-sig", newline="") as stream:
        return list(csv.DictReader(stream))


def check_ids(ids, expected, label):
    check(len(ids) == len(set(ids)), f"{label}: duplicate IDs")
    check(set(ids) == expected, f"{label}: missing/extra IDs {set(ids) ^ expected}")


def check_links():
    count = 0
    ignored = {".git", "node_modules", "dist", "coverage", "generated", "test-results", "playwright-report"}
    paths = []
    for directory, dirs, files in os.walk(ROOT):
        dirs[:] = [name for name in dirs if name not in ignored]
        paths.extend(Path(directory) / name for name in files if name.endswith(".md"))
    for path in sorted(paths):
        contents = re.sub(r"```.*?```", "", path.read_text(encoding="utf-8"), flags=re.S)
        for match in re.finditer(r"!?\[[^\]\n]+\]\(([^\s)]+)\)", contents):
            target = urlsplit(match.group(1))
            if target.scheme or target.netloc or not target.path:
                continue
            linked = (path.parent / unquote(target.path)).resolve()
            count += 1
            check(linked.is_relative_to(ROOT) and linked.exists(), f"{path.relative_to(ROOT)}: broken link {match.group(1)}")
    return count


def check_baseline():
    requirements = set()
    for prefix, count, name in (
        ("RF", 24, "03-requisitos-funcionales.md"),
        ("RNF", 23, "04-requisitos-no-funcionales.md"),
        ("RN", 26, "05-reglas-negocio.md"),
    ):
        content = (DOCS / name).read_text(encoding="utf-8")
        ids = re.findall(rf"^\|\s*({prefix}\d{{2}})\s*\|", content, re.M)
        expected = {f"{prefix}{i:02d}" for i in range(1, count + 1)}
        check_ids(ids, expected, name)
        requirements.update(expected)

    stories = re.findall(r"^## (HU\d{2})\b", (DOCS / "06-historias-aceptacion.md").read_text(encoding="utf-8"), re.M)
    expected_stories = {f"HU{i:02d}" for i in range(1, 25)}
    check_ids(stories, expected_stories, "user stories")
    backlog = read_csv(DOCS / "backlog.csv")
    check_ids([row["Historia"] for row in backlog], expected_stories, "backlog stories")
    check_ids([row["Requisito"] for row in backlog], {f"RF{i:02d}" for i in range(1, 25)}, "backlog requirements")
    trace = read_csv(DOCS / "architecture/16-trazabilidad.csv")
    check_ids([row["ID"] for row in trace], requirements, "traceability")
    for row in trace:
        check((DOCS / row["Fuente Fase 1"]).exists(), f"Traceability missing source: {row['ID']}")
        check(bool(row["Componente responsable"] and row["Evidencia prevista"]), f"Traceability incomplete: {row['ID']}")
    return len(requirements), len(stories)


def check_diagrams():
    diagrams = DOCS / "architecture/diagrams"
    rendered = sorted(diagrams.glob("*.svg"))
    check(len(rendered) == 9, f"Expected 9 SVG diagrams, got {len(rendered)}")
    for path in rendered:
        check(any(path.with_suffix(suffix).exists() for suffix in (".dot", ".mmd", ".bpmn")), f"No editable source: {path.name}")
    xml_files = rendered + sorted(diagrams.glob("*.bpmn"))
    for path in xml_files:
        try:
            ET.parse(path)
        except ET.ParseError as exc:
            ERRORS.append(f"Invalid XML {path.name}: {exc}")
    return len(rendered), len(xml_files)


def main():
    links = check_links()
    requirements, stories = check_baseline()
    diagrams, xml_count = check_diagrams()
    if ERRORS:
        print("\n".join(f"ERROR: {error}" for error in ERRORS), file=sys.stderr)
        return 1
    print(f"PASS: {links} local links, {requirements} requirement/rule IDs, {stories} stories, {diagrams} SVG diagrams, {xml_count} XML files.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
