"""The start offers' location in deploy/nginx.conf (lane p-start-server, integration car 17): POST /api/starts reaches the
API through its own exact block, POST only, small bodies, no cookie or credential, the client address the hub's front proxy
appended (the API's per-client limits trust it: review finding 2). The admin's /api/admin/starts goes through the existing
^~ /api/admin/ block. Uses the helpers of test_nginx_routes.py (read only there). Controls: the config without the block
sends the URL to the static site, and each fault of the block is caught.

Run: python3 -m unittest discover -s apps/api/tests -v
"""
from __future__ import annotations

import re
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from test_nginx_routes import CONF, route, trusts_only_the_front_proxy  # noqa: E402

URI = "/api/starts"


def starts_route_problems(conf: str) -> list[str]:
    loc, _ = route(conf, URI)
    if (loc.mod, loc.pattern) != ("=", URI):
        return [f"{URI}: served by location {loc.mod} {loc.pattern}, not by = {URI}"]
    body, out = loc.body, []
    if not re.search(r"proxy_pass\s+\$api_upstream/api/starts;", body):
        out.append(f"{URI}: no proxy_pass $api_upstream/api/starts")
    if not re.search(r"limit_except\s+POST\s*\{\s*deny\s+all;\s*\}", body):
        out.append(f"{URI}: not limited to POST")
    size = re.search(r"client_max_body_size\s+(\d+)k;", body)
    if size is None or not 1 <= int(size.group(1)) <= 8:
        out.append(f"{URI}: client_max_body_size {size.group(0) if size else 'missing'}: an offer is at most 1024 bytes")
    if not re.search(r'proxy_set_header\s+Cookie\s+"";', body):
        out.append(f"{URI}: the visitor's cookies are passed on")
    if not re.search(r'proxy_set_header\s+Authorization\s+"";', body):
        out.append(f"{URI}: an Authorization header is passed on")
    if not trusts_only_the_front_proxy(body):
        out.append(f"{URI}: the client address is not the one the front proxy appended")
    return out


class StartsRoute(unittest.TestCase):
    conf = CONF.read_text(encoding="utf-8")

    def test_the_offer_url_reaches_the_api_through_its_own_location(self):
        self.assertEqual(starts_route_problems(self.conf), [])

    def test_the_admin_starts_urls_go_through_the_admin_block(self):
        for uri in ("/api/admin/starts", "/api/admin/starts/accept"):
            loc, _ = route(self.conf, uri)
            self.assertEqual((loc.mod, loc.pattern), ("^~", "/api/admin/"), uri)

    def test_control_without_the_location_the_url_falls_to_the_static_site(self):
        cut = re.sub(r"\n[ \t]*location = /api/starts \{.*?\n    \}\n", "\n", self.conf, flags=re.S)
        self.assertNotEqual(cut, self.conf, "the starts location was not found to cut")
        loc, _ = route(cut, URI)
        self.assertEqual((loc.mod, loc.pattern), ("", "/"))
        self.assertEqual(len(starts_route_problems(cut)), 1)

    def test_control_each_fault_of_the_location_is_caught(self):
        faults = {
            "GET too": ("limit_except POST { deny all; }", "limit_except GET POST { deny all; }"),
            "no limit_except": ("limit_except POST { deny all; }", ""),
            "bodies too big": ("client_max_body_size 4k;", "client_max_body_size 1100k;"),
            "no limit on the body": ("client_max_body_size 4k;", ""),
            "another API path": ("proxy_pass $api_upstream/api/starts;", "proxy_pass $api_upstream/api/tracks;"),
            "the visitor's address": ("proxy_set_header X-Forwarded-For $remote_addr;", "proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;"),
            "no real-IP": ("real_ip_recursive on;", ""),
            "a cookie passed on": ('proxy_set_header Cookie "";', ""),
            "a credential passed on": ('proxy_set_header Authorization "";', ""),
        }
        start = self.conf.index("location = /api/starts {")
        end = self.conf.index("\n    }\n", start)
        block = self.conf[start:end]
        for name, (old, new) in faults.items():
            self.assertIn(old, block, name)
            broken = self.conf[:start] + block.replace(old, new, 1) + self.conf[end:]
            self.assertNotEqual(starts_route_problems(broken), [], name)


if __name__ == "__main__":
    unittest.main()
