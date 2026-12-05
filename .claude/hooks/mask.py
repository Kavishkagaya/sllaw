#!/usr/bin/env python3
"""Filter for anything read from the user's signed-in browser (guard.py `own_browser_snapshot`): drops what text boxes
hold and hides any long token, so a key shown on a dashboard never reaches the chat (2026-12-05)."""
import re
import sys

TOKEN = re.compile(r"[A-Za-z0-9_\-+/=.]{20,}")


def mask(line):
    line = re.sub(r"^(\s*- textbox .*\[[^\]]*\]):.*$", r"\1: <hidden>", line)
    line = re.sub(r"(://[^\s:/@]+:)[^\s@]+@", r"\1<hidden>@", line)  # a password inside a connection address
    line = re.sub(r"npg_\w+", "<hidden>", line)  # a Neon password on its own
    return TOKEN.sub("<hidden>", line)


if __name__ == "__main__":
    for line in sys.stdin:
        sys.stdout.write(mask(line.rstrip("\n")) + "\n")
