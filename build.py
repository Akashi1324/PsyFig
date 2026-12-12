"""Bundle the offline editor. No server or package installation required."""
from pathlib import Path
import re

base = Path(__file__).resolve().parent
template = (base / "index.html").read_text(encoding="utf-8")
def embed_style(match):
    css = (base / match[1]).read_text(encoding="utf-8")
    return "<style>\n" + css + "\n</style>"

template = re.sub(r'<link rel="stylesheet" href="([\w.-]+)">', embed_style, template)

def embed(match):
    js = (base / match[1]).read_text(encoding="utf-8")
    if "</script" in js.lower():
        raise ValueError(f"Unsafe closing tag in {match[1]}")
    return "<script>\n" + js + "\n</script>"

output = re.sub(r'<script src="([\w.-]+)"></script>', embed, template)
staging = base / "PsyFig.new.html"
staging.write_text(output, encoding="utf-8")
staging.replace(base / "PsyFig.html")
