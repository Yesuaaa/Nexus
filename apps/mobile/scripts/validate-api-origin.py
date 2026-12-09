"""Xcode prebuild origin validation. No network or credentials are used."""
import ipaddress
import os
import re
from urllib.parse import urlsplit


def validate(value, debug=False):
    if not value and debug:
        return "http://localhost:3001"
    if not re.fullmatch(r"https?://[A-Za-z0-9.-]+(?::[0-9]{1,5})?/?", value):
        raise ValueError("NEXUS_API_BASE_URL must be an explicit HTTP(S) origin")
    url = urlsplit(value)
    host = (url.hostname or "").lower().rstrip(".")
    if not host or any(not part or part.startswith("-") or part.endswith("-") for part in host.split(".")):
        raise ValueError("Invalid API host")
    if url.port is not None and not 1 <= url.port <= 65535:
        raise ValueError("Invalid API port")
    local = "." not in host or host.endswith((".localhost", ".local", ".internal"))
    if re.fullmatch(r"[0-9.]+", host) or host.startswith("0x"):
        try:
            address = ipaddress.ip_address(host)
            local = local or not address.is_global
        except ValueError:
            local = True
    if not debug and (url.scheme != "https" or local):
        raise ValueError("Release requires a remote HTTPS API origin")
    return value.rstrip("/")


if __name__ == "__main__":
    validate(os.environ.get("NEXUS_API_BASE_URL", ""), os.environ.get("CONFIGURATION") == "Debug")
