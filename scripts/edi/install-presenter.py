"""Install the private Easy Does It helper for the signed-in Mac user."""
import os
import pathlib
import plistlib
import shutil
import subprocess
import sys
import tempfile
import time

root = pathlib.Path(__file__).resolve().parents[2]
home = pathlib.Path.home()
dest = home / "Library/Application Support/Daedalus/Easy Does It"
label = "com.tallkarol.daedalus-easy-does-it"
agent = home / "Library/LaunchAgents" / (label + ".plist")
domain = "gui/" + str(os.getuid())
node = shutil.which("node")
assert node and sys.platform == "darwin" and os.getuid() != 0
os.umask(0o077)
dest.mkdir(mode=0o700, parents=True, exist_ok=True)
agent.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
if agent.exists() and plistlib.loads(agent.read_bytes()).get("Label") != label:
    raise SystemExit("Unexpected service configuration")
bundle = pathlib.Path(tempfile.mkdtemp(prefix="presenter-", dir=dest))
# Pin a private copy so a branch switch or a new checkout cannot change a
# running service. No repository environment, database, OAuth or project files.
for folder, names in [
    ("scripts/edi", ["daedalus.cjs", "presenter.cjs", "subscriptions.cjs", "demo-google.cjs"]),
    ("lib/journey/edi", [s + ".ts" for s in ["analyst", "cube", "history", "live-answer",
                                            "model", "scope-check", "verification", "workbook"]]
                        + ["verified.json"]),
    ("data", ["easy-history.json"])
]:
    (bundle / folder).mkdir(parents=True)
    for name in names:
        shutil.copyfile(root / folder / name, bundle / folder / name)
(bundle / "package.json").write_text('{"private":true}')
shutil.copytree(root / "node_modules/jiti", bundle / "node_modules/jiti")
subprocess.run([node, "-e", 'require("./scripts/edi/daedalus.cjs")'], cwd=bundle, check=True)

config = {
    "Label": label,
    "ProgramArguments": [node, "scripts/edi/presenter.cjs", "start"],
    "WorkingDirectory": str(bundle),
    "EnvironmentVariables": {"PATH": "/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin"},
    "StandardErrorPath": str(dest / "presenter-errors.log"),
    "RunAtLoad": True,
    "KeepAlive": {"SuccessfulExit": False},
    "ThrottleInterval": 20,
}
service = domain + "/" + label
def loaded():
    return subprocess.run(["launchctl", "print", service], stdout=subprocess.DEVNULL,
                          stderr=subprocess.DEVNULL).returncode == 0

if agent.exists() and loaded():
    subprocess.run(["launchctl", "bootout", service], check=True)
    # bootout returns while launchd may still be releasing the old label.
    for _ in range(50):
        time.sleep(0.2)
        if not loaded():
            break
    else:
        raise SystemExit("Previous presenter still running")
agent.write_bytes(plistlib.dumps(config))
for _ in range(5):
    result = subprocess.run(["launchctl", "bootstrap", domain, str(agent)], capture_output=True)
    if result.returncode == 0:
        break
    time.sleep(1)
else:
    raise SystemExit(result.stderr.decode())
print("Installed", label, bundle.name)
