"""Exercise the actual Android release-build guard, without building or networking."""
import json
import os
import pathlib
import subprocess

root = pathlib.Path(__file__).resolve().parents[1]
artifacts = root.parents[1] / ".local-testing" / "release-origin"
artifacts.mkdir(parents=True, exist_ok=True)
cases = [
    ("missing", None, False),
    ("http", "http://api.example.com", False),
    ("localhost", "https://localhost", False),
    ("emulator", "https://10.0.2.2", False),
    ("loopback", "https://127.0.0.1", False),
    ("private", "https://192.168.1.1", False),
    ("credentials", "https://user:secret@api.example.com", False),
    ("path", "https://api.example.com/api", False),
    ("query", "https://api.example.com?q=1", False),
    ("fragment", "https://api.example.com#fragment", False),
    ("unresolved", "$(NEXUS_API_BASE_URL)", False),
    ("accepted", "https://compile.example.com/", True),
]
results = []
env = dict(os.environ)
env.pop("NEXUS_API_BASE_URL", None)
for name, value, accepted in cases:
    args = [str(root / ("gradlew.bat" if os.name == "nt" else "gradlew")),
            ":androidApp:validateReleaseApiOrigin", "--offline", "--console=plain"]
    if value is not None:
        args.append("-PNEXUS_API_BASE_URL=" + value)
    with (artifacts / (name + ".log")).open("w", encoding="utf-8") as log:
        result = subprocess.run(args, cwd=root, env=env, stdout=log, stderr=subprocess.STDOUT)
    output = (artifacts / (name + ".log")).read_text(encoding="utf-8")
    passed = (result.returncode == 0) if accepted else (result.returncode != 0 and "explicit remote HTTPS origin" in output)
    results.append(dict(case=name, exit_code=result.returncode, passed=passed, artifact=str(artifacts / (name + ".log"))))
    print(name, "PASS" if passed else "FAIL", "exit", result.returncode, flush=True)
(artifacts / "results.json").write_text(json.dumps(results, indent=2) + "\n", encoding="utf-8")
raise SystemExit(0 if all(result["passed"] for result in results) else 1)
