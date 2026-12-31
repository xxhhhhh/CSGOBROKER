import json
import unittest
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch

import indexnow


class IndexNowTest(unittest.TestCase):
    def test_sitemap_window_and_deduplication(self):
        with TemporaryDirectory() as tmp:
            root = Path(tmp)
            (root / "sitemap.xml").write_text("""
                <sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
                  <sitemap><loc>https://csgobroker.cc/sitemap_main.xml</loc></sitemap>
                  <sitemap><loc>https://csgobroker.cc/sitemap_topics.xml</loc></sitemap>
                </sitemapindex>""")
            xml = """
                <urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
                  <url><loc>https://csgobroker.cc/a</loc><lastmod>2026-12-29</lastmod></url>
                  <url><loc>https://csgobroker.cc/b</loc><lastmod>2026-12-30</lastmod></url>
                  <url><loc>https://csgobroker.cc/c</loc><lastmod>2026-12-31T23:59:59Z</lastmod></url>
                  <url><loc>https://csgobroker.cc/d</loc><lastmod>2027-01-01</lastmod></url>
                  <url><loc>https://csgobroker.cc/e</loc></url>
                </urlset>"""
            (root / "sitemap_main.xml").write_text(xml)
            other = root / "sitemap_topics.xml"
            other.write_text(xml)
            today = date(2026, 12, 31)
            self.assertEqual(indexnow.recent_urls(root, today), [
                "https://csgobroker.cc/b", "https://csgobroker.cc/c"])
            other.write_text(xml.replace("csgobroker.cc", "csgobroker.cc.example.org"))
            with self.assertRaisesRegex(ValueError, "host"):
                indexnow.recent_urls(root, today)

    @patch("indexnow.HTTPSConnection")
    def test_large_submission(self, connect):
        client = connect.return_value
        client.getresponse.return_value.status = 202
        urls = [f"https://csgobroker.cc/{n}" for n in range(28_774)]
        indexnow.submit(urls, "test-key")
        payloads = [json.loads(call.args[2]) for call in client.request.call_args_list]
        self.assertEqual([len(body["urlList"]) for body in payloads], [10000, 10000, 8774])
        self.assertEqual([url for body in payloads for url in body["urlList"]], urls)
        self.assertEqual(payloads[0]["keyLocation"], "https://csgobroker.cc/test-key.txt")

    @patch("indexnow.post", side_effect=[200, 400])
    def test_empty_dry_run_and_rejection(self, post):
        indexnow.submit([], "test-key")
        indexnow.submit(["https://csgobroker.cc"], None, dry_run=True)
        post.assert_not_called()
        with self.assertRaisesRegex(RuntimeError, "Batch 2 .*HTTP 400"):
            indexnow.submit(["https://csgobroker.cc"] * 10001, "test-key")
