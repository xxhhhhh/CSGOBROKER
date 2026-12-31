"""Submit the deployed site's recent sitemap URLs to IndexNow in bounded requests."""

import argparse
import json
import os
import re
import xml.etree.ElementTree as ET
from datetime import date, datetime, timedelta, timezone
from http.client import HTTPSConnection
from pathlib import Path
from urllib.parse import urlsplit

HOST = "csgobroker.cc"
BATCH_SIZE = 10_000


def recent_urls(root, today):
    # Retain the former sitemap_days_ago=1 window, inclusive of both UTC days.
    start = today - timedelta(days=1)
    index = ET.parse(root / "sitemap.xml")
    files = set()
    for entry in index.findall("{*}sitemap"):
        loc = entry.findtext("{*}loc", "").strip()
        match = re.fullmatch(r"https://csgobroker[.]cc/(sitemap_[a-z_]+[.]xml)", loc)
        if not match:
            raise ValueError("Invalid sitemap location")
        files.add(match.group(1))
    if not files:
        raise ValueError("Empty sitemap index")

    urls = set()
    for filename in sorted(files):
        document = ET.parse(root / filename)
        for entry in document.findall("{*}url"):
            url = entry.findtext("{*}loc", "").strip()
            parsed = urlsplit(url)
            if parsed.scheme != "https" or parsed.netloc != HOST:
                raise ValueError(f"Unexpected URL host in {filename}")
            stamp = entry.findtext("{*}lastmod", "").strip()
            if stamp and start <= date.fromisoformat(stamp[:10]) <= today:
                urls.add(url)
    print(f"{len(files)} sitemaps, {len(urls)} unique URLs from {start} through {today}")
    return sorted(urls)


def post(payload):
    connection = HTTPSConnection("api.indexnow.org", timeout=60)
    try:
        connection.request("POST", "/indexnow", json.dumps(payload).encode(),
                           {"Content-Type": "application/json; charset=utf-8"})
        return connection.getresponse().status
    finally:
        connection.close()


def submit(urls, key, *, dry_run=False):
    if not dry_run and not key:
        raise ValueError("Missing INDEX_NOW_API_KEY")
    for start in range(0, len(urls), BATCH_SIZE):
        batch = urls[start:start + BATCH_SIZE]
        label = f"Batch {start // BATCH_SIZE + 1} ({len(batch)} URLs)"
        if dry_run:
            print(f"{label} dry run")
            continue
        status = post({
            "host": HOST,
            "key": key,
            "keyLocation": f"https://{HOST}/{key}.txt",
            "urlList": batch,
        })
        if status not in (200, 202):
            raise RuntimeError(f"{label} failed with HTTP {status}")
        print(f"{label} HTTP {status}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("root", nargs="?", type=Path, default=Path("."))
    parser.add_argument("--dry-run", action="store_true", help="Only report batch sizes")
    parser.add_argument("--as-of", help="UTC date ending a two-day retry window (YYYY-MM-DD)")
    args = parser.parse_args()
    today = datetime.now(timezone.utc).date()
    end = date.fromisoformat(args.as_of) if args.as_of else today
    if end > today:
        parser.error("--as-of cannot be in the future")
    urls = recent_urls(args.root, end)
    submit(urls, os.environ.get("INDEX_NOW_API_KEY"), dry_run=args.dry_run)
