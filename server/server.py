"""Sheba Point launcher.
Run from the project root: python server/server.py
"""
from pathlib import Path
import os
import subprocess

SERVER_DIR = Path(__file__).resolve().parent
ENTRY = SERVER_DIR / "src" / "server.js"
if not ENTRY.exists():
    raise SystemExit(f"Missing server entry: {ENTRY}")
try:
    raise SystemExit(subprocess.call(["node", str(ENTRY)], cwd=str(SERVER_DIR), env=os.environ.copy()))
except FileNotFoundError:
    raise SystemExit("Node.js পাওয়া যায়নি। Node.js LTS install করুন।")
