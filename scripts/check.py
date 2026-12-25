#!/usr/bin/env python3
"""
Single-command verification for Protocol Mastery:
  python3 scripts/check.py
Checks:
  1) Every <script src="..."> and <link href="..."> in index.html exists.
  2) node --check passes on all js/*.js, data/*.js, and sw.js files.
  3) CSP meta tag is present and no eval/new Function/document.write exist.
"""
import json
import pathlib
import re
import subprocess
import sys

ROOT = pathlib.Path(__file__).resolve().parent.parent
INDEX = ROOT / "index.html"


def main():
    if not INDEX.exists():
        print("FAIL: index.html missing")
        sys.exit(1)

    html = INDEX.read_text(encoding="utf-8")
    errors = 0

    # 1. CSP & referrer check
    if "Content-Security-Policy" in html:
        print("OK   CSP meta tag present")
    else:
        print("FAIL CSP meta tag missing")
        errors += 1

    # 2. Referenced local files exist
    refs = re.findall(r'(?:src|href)="([^"]+)"', html)
    for ref in refs:
        if ref.startswith(("http://", "https://", "data:", "#")):
            continue
        p = ROOT / ref
        if p.exists():
            print(f"OK   exists: {ref}")
        else:
            print(f"FAIL missing: {ref}")
            errors += 1

    # 3. JS syntax checks via node --check
    js_files = sorted(list((ROOT / "js").glob("*.js")) + list((ROOT / "data").glob("*.js")))
    if (ROOT / "sw.js").exists():
        js_files.append(ROOT / "sw.js")

    for jf in js_files:
        rel = jf.relative_to(ROOT)
        try:
            res = subprocess.run(["node", "--check", str(jf)], capture_output=True, text=True)
            if res.returncode == 0:
                print(f"OK   syntax: {rel}")
            else:
                print(f"FAIL syntax: {rel}\n{res.stderr.strip()}")
                errors += 1
        except FileNotFoundError:
            print("WARN node not found; skipping syntax check")
            break

    # 4. Dangerous sink scan
    bad_re = re.compile(r"\beval\s*\(|new\s+Function\s*\(|document\.write\s*\(")
    for jf in js_files:
        txt = jf.read_text(encoding="utf-8", errors="ignore")
        if bad_re.search(txt):
            print(f"FAIL dangerous sink in {jf.relative_to(ROOT)}")
            errors += 1

    # 5. Service Worker asset & version parity + manifest JSON validity
    sw_path = ROOT / "sw.js"
    ns_path = ROOT / "js" / "namespace.js"
    if sw_path.exists():
        sw_txt = sw_path.read_text(encoding="utf-8")
        sw_assets = set(re.findall(r"'\./([^']+)'", sw_txt))
        html_assets = {
            r for r in refs
            if not r.startswith(("http://", "https://", "data:", "#"))
        }
        missing_in_sw = sorted(html_assets - sw_assets)
        if missing_in_sw:
            print(f"FAIL sw.js missing cached assets: {', '.join(missing_in_sw)}")
            errors += 1
        else:
            print(f"OK   sw.js caches all {len(html_assets)} local HTML asset(s)")

        sw_ver = re.search(r"CACHE_NAME\s*=\s*'protocol-mastery-v([^']+)'", sw_txt)
        ns_ver = re.search(r"version:\s*'([^']+)'", ns_path.read_text(encoding="utf-8")) if ns_path.exists() else None
        if sw_ver and ns_ver and sw_ver.group(1) == ns_ver.group(1):
            print(f"OK   version parity: {ns_ver.group(1)}")
        else:
            print(f"FAIL version mismatch: namespace={ns_ver.group(1) if ns_ver else '?'} sw={sw_ver.group(1) if sw_ver else '?'}")
            errors += 1

    mf_path = ROOT / "manifest.json"
    if mf_path.exists():
        try:
            json.loads(mf_path.read_text(encoding="utf-8"))
            print("OK   manifest.json valid JSON")
        except Exception as exc:
            print(f"FAIL manifest.json invalid JSON: {exc}")
            errors += 1

    # 6. Payload size summary (low-RAM Android awareness)
    def dir_kb(folder, pattern):
        if not (ROOT / folder).exists():
            return 0.0
        return sum(p.stat().st_size for p in (ROOT / folder).glob(pattern)) / 1024.0

    js_kb = dir_kb("js", "*.js")
    css_kb = dir_kb("css", "*.css")
    data_kb = dir_kb("data", "*.js")
    print(f"INFO payload: js={js_kb:.1f}KB css={css_kb:.1f}KB data={data_kb:.1f}KB")
    for jf in sorted((ROOT / "js").glob("*.js")):
        sz_kb = jf.stat().st_size / 1024.0
        if sz_kb > 250.0:
            print(f"WARN large script (>250KB): {jf.relative_to(ROOT)} ({sz_kb:.1f}KB)")

    # 7. External resource, rule-ID hygiene & basic accessibility audit (F12)
    ext_refs = re.findall(r'<(?:script|link)\b[^>]+(?:src|href)=["\']https?://[^"\']+["\']', html, re.I)
    if ext_refs:
        print(f"FAIL external script/stylesheet detected in index.html: {len(ext_refs)}")
        errors += 1
    else:
        print("OK   no external script/stylesheet CDNs in index.html")

    prop_re = re.compile(r"\b(Ac_unsync|Ac_glitch|Ac_coherence|Ac_conv|Rdc_sync)\w*", re.I)
    prop_hits = []
    for jf in (ROOT / "js").glob("*.js"):
        txt = jf.read_text(encoding="utf-8", errors="ignore")
        if prop_re.search(txt):
            prop_hits.append(str(jf.relative_to(ROOT)))
    if prop_hits:
        print(f"FAIL legacy proprietary-style rule IDs in: {', '.join(sorted(prop_hits))}")
        errors += 1
    else:
        print("OK   tool-neutral rule IDs across js/*.js")

    a11y_checks = [
        ("html[lang]", r'<html\b[^>]*\blang="[^"]+"'),
        ("landmark <main>", r"<main\b"),
        ("landmark <header>", r"<header\b"),
        ("landmark <aside>", r"<aside\b"),
        ("#menuBtn aria-controls", r'id="menuBtn"[^>]*aria-controls="sidebar"'),
        ("#menuBtn aria-expanded", r'id="menuBtn"[^>]*aria-expanded="false"'),
    ]
    for label, pat in a11y_checks:
        if re.search(pat, html, re.I):
            print(f"OK   a11y: {label}")
        else:
            print(f"FAIL a11y missing: {label}")
            errors += 1

    # 8. Non-destructive unit tests (if Node is available)
    for test_rel in ("scripts/test_auth_session.js", "scripts/test_security_and_labs.js"):
        tp = ROOT / test_rel
        if tp.exists():
            try:
                res = subprocess.run(["node", str(tp)], capture_output=True, text=True)
                if res.returncode == 0:
                    print(f"OK   tests:  {test_rel} — {res.stdout.strip()}")
                else:
                    print(f"FAIL tests:  {test_rel}\n{res.stderr.strip()}\n{res.stdout.strip()}")
                    errors += 1
            except FileNotFoundError:
                break

    print(f"\nSUMMARY: {errors} error(s)")
    sys.exit(1 if errors else 0)


if __name__ == "__main__":
    main()
