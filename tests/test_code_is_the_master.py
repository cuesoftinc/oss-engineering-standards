from __future__ import annotations

import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# What an agent would need to read, write or check a Figma file.
WAYS_IN = re.compile(
    r"figma\.com|FIGMA_TOKEN|plugin api|use_figma|get_design_context",
    re.IGNORECASE,
)
FIGMA = re.compile(r"\bfigma(?!-)", re.IGNORECASE)


def faults(files: dict[str, str]) -> list[str]:
    """Figma is not used: a file may name it only beside the rule that the code is the master."""
    found = []
    for name, text in files.items():
        found += [f"{name}: {way}" for way in WAYS_IN.findall(text)]
        flat = " ".join(text.split()).lower()
        if FIGMA.search(text) and "code is the master" not in flat:
            found.append(f"{name}: names Figma without saying the code is the master")
    return found


class CodeIsTheMasterTest(unittest.TestCase):
    def test_no_skill_sends_anyone_to_figma(self) -> None:
        files = {
            str(path.relative_to(ROOT)): path.read_text(encoding="utf-8")
            for folder in ("skills", "evals")
            for path in sorted((ROOT / folder).rglob("*"))
            if path.suffix in {".md", ".json", ".yaml", ".yml", ".py", ".mjs"}
        }
        self.assertGreater(len(files), 50)
        self.assertEqual(faults(files), [])

    def test_the_check_sees_each_fault(self) -> None:
        self.assertEqual(len(faults({"a.md": "Match the Figma frame."})), 1)
        self.assertEqual(
            len(faults({"a.md": "The code is the master. Set FIGMA_TOKEN."})), 1
        )
        self.assertEqual(
            faults({"a.md": "The code is\nthe master. Source: Figma 1:2"}), []
        )
        self.assertEqual(faults({"a.yaml": "kind: ConfigMap"}), [])


if __name__ == "__main__":
    unittest.main()
