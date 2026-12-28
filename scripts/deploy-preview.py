#!/usr/bin/env python3
"""Deploy Oddquarium Adventure 1.0.0 ke Vercel project PREVIEW terpisah.

Project tujuan HARDCODED: `oddquarium-adventure`
(https://oddquarium-adventure.vercel.app).

JANGAN PERNAH menimpa:
  - `oddquarium`            -> live lama https://oddquarium.vercel.app
  - `oddquarium-prototype`  -> https://oddquarium-prototype.vercel.app
Script ini menolak nama project lain (tidak ada flag untuk menggantinya).

Pola sama seperti prototipe (oddquarium-prototype/scripts/deploy.py):
helper custom.vercel hanya upload index.html sehingga subfolder 404,
jadi tiap file static di-upload via Files API POST /v2/files (sha1,
header x-vercel-digest), lalu deployment dibuat dengan builds
@vercel/static. Kredensial lewat surrogate custom.vercel, tidak pernah
ditulis/dicetak di sini.

DEFAULT = DRY-RUN (daftar file + preflight, TANPA network).
Deploy sungguhan hanya dengan flag eksplisit --deploy, dan itu pun
menunggu integrasi koordinator (instruksi tim QA/Deploy 2026-12-27).

Contoh:
  python3 scripts/deploy-preview.py                 # dry-run / preflight
  python3 scripts/deploy-preview.py --root DIR      # dry-run root lain
  python3 scripts/deploy-preview.py --deploy        # deploy sungguhan
  python3 scripts/deploy-preview.py --deploy --skip-verify
"""
import argparse
import hashlib
import importlib.util
import json
import os
import re
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed

PROJECT = "oddquarium-adventure"
FORBIDDEN_PROJECTS = {"oddquarium", "oddquarium-prototype"}
EXPECTED_ALIAS = "oddquarium-adventure.vercel.app"

# Ekstensi static yang boleh ikut ter-deploy. Di luar ini = tidak di-upload
# (sumber .py/.md/.aseprite/.psd, screenshot qa-*, dsb. tertinggal di lokal).
STATIC_EXTS = {
    ".html", ".htm", ".js", ".mjs", ".css", ".json", ".txt", ".xml",
    ".png", ".jpg", ".jpeg", ".webp", ".gif", ".svg", ".ico", ".avif",
    ".mp3", ".ogg", ".wav", ".m4a",
    ".woff", ".woff2", ".ttf", ".otf",
    ".webmanifest",
}
# Direktori yang tidak pernah ikut deploy (relatif terhadap root build).
EXCLUDE_DIRS = {
    "scripts", "qa", "node_modules", ".git", "__pycache__",
    "screenshots", "source", "sources", "raw", "archive", "arsip",
}
EXCLUDE_PREFIXES = ("qa-", "screenshot", ".")  # nama file diawali ini -> skip


def collect_files(root):
    """Kumpulkan file static di bawah root. Return list dict {rel, full, size, sha}."""
    entries, skipped = [], []
    for dirpath, dirnames, names in os.walk(root):
        rel_dir = os.path.relpath(dirpath, root)
        dirnames[:] = sorted(
            d for d in dirnames
            if d not in EXCLUDE_DIRS and not d.startswith(".")
        )
        for name in sorted(names):
            full = os.path.join(dirpath, name)
            rel = os.path.normpath(os.path.join(rel_dir, name)) if rel_dir != "." else name
            ext = os.path.splitext(name)[1].lower()
            if name.startswith(EXCLUDE_PREFIXES) or ext not in STATIC_EXTS:
                skipped.append(rel)
                continue
            data = open(full, "rb").read()
            entries.append({
                "rel": rel.replace(os.sep, "/"),
                "full": full,
                "size": len(data),
                "sha": hashlib.sha1(data).hexdigest(),
            })
    entries.sort(key=lambda e: e["rel"])
    return entries, skipped


def preflight(root, entries):
    """Cek wajib sebelum deploy. Return list masalah (kosong = aman)."""
    problems = []
    rels = {e["rel"] for e in entries}
    if "index.html" not in rels:
        problems.append("index.html tidak ada di root build")
        return problems
    # Referensi lokal di index.html (src=/href=) harus ikut ter-upload.
    html = open(os.path.join(root, "index.html"), encoding="utf-8", errors="replace").read()
    for ref in re.findall(r"""(?:src|href)\s*=\s*["']([^"']+)["']""", html):
        if ref.startswith(("http://", "https://", "//", "data:", "#", "mailto:")):
            continue
        clean = ref.split("?")[0].split("#")[0].lstrip("./").lstrip("/")
        if clean and clean not in rels:
            problems.append(f"index.html mereferensikan {ref!r} tapi file tidak ikut deploy")
    # Path deploy tidak boleh bocor ke project terlarang / absolut lokal.
    for e in entries:
        if e["rel"].startswith("/") or ".." in e["rel"].split("/"):
            problems.append(f"path tidak aman: {e['rel']}")
    return problems


def print_plan(root, entries, skipped):
    total = sum(e["size"] for e in entries)
    print(f"project tujuan : {PROJECT}  (https://{EXPECTED_ALIAS})")
    print(f"root build     : {root}")
    print(f"file di-upload : {len(entries)} file, {total / 1e6:.2f} MB")
    print(f"file di-skip   : {len(skipped)} (qa-*/.md/.py/scripts/qa/dll)")
    by_ext = {}
    for e in entries:
        ext = os.path.splitext(e["rel"])[1].lower() or "(tanpa ext)"
        n, s = by_ext.get(ext, (0, 0))
        by_ext[ext] = (n + 1, s + e["size"])
    for ext, (n, s) in sorted(by_ext.items(), key=lambda kv: -kv[1][1]):
        print(f"  {ext:<12} {n:>4} file  {s / 1e6:>7.2f} MB")
    print("5 file terbesar:")
    for e in sorted(entries, key=lambda e: -e["size"])[:5]:
        print(f"  {e['size'] / 1e6:>7.2f} MB  {e['rel']}")
    if total > 100 * 1e6:
        print("PERINGATAN: total >100 MB, cek aset mentah ikut terbawa atau tidak.")


def load_vercel_helper():
    """Import helper custom.vercel (api_call) + surrogate, pola prototipe."""
    sys.path.insert(0, "/opt/muse/skills/custom-connector-setup/bin")
    from dynamic_credentials import add_surrogate_to_request  # noqa: F401
    spec = importlib.util.spec_from_file_location(
        "vercel_helper",
        os.path.expanduser("~/workspace/custom-connectors/custom.vercel/bin/vercel.py"),
    )
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod, add_surrogate_to_request


def upload_one(entry, add_surrogate):
    """Upload 1 file ke Files API. Return rel; raise RuntimeError bila gagal."""
    data = open(entry["full"], "rb").read()
    last_err = None
    for attempt in range(3):
        req = urllib.request.Request("https://api.vercel.com/v2/files", data=data, method="POST")
        req.add_header("Content-Type", "application/octet-stream")
        req.add_header("x-vercel-digest", entry["sha"])
        add_surrogate(req, "custom.vercel", allowed_hosts=["api.vercel.com"])
        try:
            with urllib.request.urlopen(req, timeout=120) as r:
                r.read()
            return entry["rel"]
        except urllib.error.HTTPError as e:
            body = e.read().decode(errors="replace")[:300]
            # File dengan sha sama sudah ada di Vercel -> bukan error.
            if e.code == 409 or "already" in body.lower():
                return entry["rel"]
            last_err = f"HTTP {e.code}: {body}"
            if e.code in (401, 403):
                break  # kredensial ditolak, retry tidak membantu
        except (urllib.error.URLError, TimeoutError) as e:
            last_err = str(e)
        time.sleep(2 * (attempt + 1))
    raise RuntimeError(f"upload gagal {entry['rel']}: {last_err}")


def changed_only(mod, entries):
    """Bandingkan sha lokal vs tree deployment production terakhir.

    Tree live terbungkus folder root "src/" (outputDirectory "."),
    jadi prefix itu dibuang sekali: src/assets/... -> assets/...,
    src/src/cast.js -> src/cast.js. Return subset entries yang
    berubah/baru saja yang perlu di-upload (hemat kuota upload).
    """
    d = mod.api_call(
        "GET", f"/v6/deployments?app={PROJECT}&limit=1&target=production")
    deps = d.get("deployments") or []
    if not deps:
        print("changed-only: tidak ada deployment sebelumnya, upload semua")
        return entries
    tree = mod.api_call("GET", f"/v6/deployments/{deps[0]['uid']}/files")
    live = {}

    def walk(nodes, prefix=""):
        for n in nodes or []:
            p = f"{prefix}{n['name']}"
            if n.get("type") == "directory":
                walk(n.get("children"), p + "/")
            else:
                live[p[4:] if p.startswith("src/") else p] = n.get("uid")

    walk(tree)
    changed = [e for e in entries if live.get(e["rel"]) != e["sha"]]
    removed = [k for k in live if k not in {e["rel"] for e in entries}]
    print(f"changed-only vs {deps[0]['uid']}: {len(changed)} berubah/baru "
          f"dari {len(entries)} file, {len(removed)} terhapus dari live")
    for e in changed:
        print(f"  upload {e['rel']}")
    return changed


def deploy(root, entries, verify=True, changed=False):
    assert PROJECT not in FORBIDDEN_PROJECTS
    mod, add_surrogate = load_vercel_helper()

    # Harmless read dulu (aturan connector): buktikan token hidup.
    user = mod.api_call("GET", "/v2/user")
    print("token OK, user:", (user.get("user") or {}).get("username"))

    to_upload = changed_only(mod, entries) if changed else entries
    print(f"upload {len(to_upload)} file via Files API ...")
    done = 0
    with ThreadPoolExecutor(max_workers=6) as pool:
        futures = {pool.submit(upload_one, e, add_surrogate): e for e in to_upload}
        for fut in as_completed(futures):
            fut.result()  # raise -> deploy batal, belum ada deployment dibuat
            done += 1
            if done % 50 == 0 or done == len(to_upload):
                print(f"  {done}/{len(to_upload)}")
    print("semua file ter-upload")

    body = {
        "name": PROJECT,
        "files": [{"file": e["rel"], "sha": e["sha"], "size": e["size"]} for e in entries],
        "projectSettings": {"framework": None, "buildCommand": None, "outputDirectory": "."},
        "target": "production",  # production DARI PROJECT PREVIEW INI, bukan live lama
        "builds": [{"src": "**/*", "use": "@vercel/static"}],
    }
    created = mod.api_call(
        "POST", "/v13/deployments?forceNew=1&skipAutoDetectionConfirmation=1", body)
    did = created.get("id")
    print("deployment", did, created.get("url"))
    if not did:
        print("respons tanpa deployment id:", json.dumps(created)[:500], file=sys.stderr)
        return 1

    state, alias = None, None
    for _ in range(60):  # maks ~5 menit
        time.sleep(5)
        st = mod.api_call("GET", f"/v13/deployments/{did}")
        state, alias = st.get("readyState"), st.get("alias") or []
        print(state, st.get("url"), alias)
        if state in ("READY", "ERROR", "CANCELED"):
            break
    if state != "READY":
        print(f"deployment berakhir {state}", file=sys.stderr)
        return 1
    if EXPECTED_ALIAS not in alias:
        print(f"PERINGATAN: alias {alias} tidak memuat {EXPECTED_ALIAS} "
              "(nama project mungkin sudah dipakai akun lain) — laporkan alias asli.")

    if verify:
        return verify_live(root, entries, alias)
    return 0


def verify_live(root, entries, alias):
    """Fetch URL preview dan bandingkan index.html + sampel aset dgn lokal."""
    base = f"https://{EXPECTED_ALIAS}" if EXPECTED_ALIAS in (alias or []) else f"https://{alias[0]}"
    print(f"verifikasi live: {base}/")
    ok = True

    def fetch(path):
        req = urllib.request.Request(base + path, headers={"User-Agent": "oddquarium-qa"})
        with urllib.request.urlopen(req, timeout=30) as r:
            return r.status, r.read()

    local_index = open(os.path.join(root, "index.html"), "rb").read()
    try:
        status, body = fetch("/")
        same = hashlib.sha1(body).hexdigest() == hashlib.sha1(local_index).hexdigest()
        print(f"  GET / -> {status}, index.html {'IDENTIK' if same else 'BEDA dari lokal!'}")
        ok = ok and status == 200 and same
    except Exception as e:  # noqa: BLE001
        print(f"  GET / GAGAL: {e}")
        ok = False

    # Sampel: 1 file JS terbesar + 1 aset terbesar (bukti subfolder tidak 404).
    samples = []
    for exts in ({".js", ".mjs"}, {".webp", ".png", ".jpg", ".mp3", ".ogg"}):
        cand = [e for e in entries if os.path.splitext(e["rel"])[1].lower() in exts]
        if cand:
            samples.append(max(cand, key=lambda e: e["size"]))
    for e in samples:
        try:
            status, body = fetch("/" + urllib.request.quote(e["rel"]))
            same = len(body) == e["size"]
            print(f"  GET /{e['rel']} -> {status}, ukuran {'cocok' if same else 'BEDA'}")
            ok = ok and status == 200 and same
        except Exception as ex:  # noqa: BLE001
            print(f"  GET /{e['rel']} GAGAL: {ex}")
            ok = False
    print("VERIFIKASI", "LULUS" if ok else "GAGAL — jangan umumkan link dulu")
    return 0 if ok else 1


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--root", default=os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
                    help="folder build (default: induk folder scripts/ ini)")
    ap.add_argument("--deploy", action="store_true",
                    help="deploy sungguhan (tanpa flag ini: dry-run, tanpa network)")
    ap.add_argument("--skip-verify", action="store_true",
                    help="lewati fetch verifikasi setelah READY")
    ap.add_argument("--changed-only", action="store_true",
                    help="upload hanya file berubah vs deployment terakhir")
    args = ap.parse_args()

    root = os.path.abspath(os.path.expanduser(args.root))
    if not os.path.isdir(root):
        print(f"root tidak ada: {root}", file=sys.stderr)
        return 2
    entries, skipped = collect_files(root)
    print_plan(root, entries, skipped)
    problems = preflight(root, entries)
    if problems:
        print("PREFLIGHT GAGAL:")
        for p in problems:
            print("  -", p)
        return 1
    print("preflight OK (index.html ada, referensi lokal lengkap)")
    if not args.deploy:
        print("\nDRY-RUN selesai, TIDAK ada yang di-deploy. "
              "Deploy sungguhan: tambah --deploy (setelah integrasi koordinator).")
        return 0
    return deploy(root, entries, verify=not args.skip_verify,
                  changed=args.changed_only)


if __name__ == "__main__":
    sys.exit(main())
