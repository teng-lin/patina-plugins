# `tv_transfer.py` (for `patina-plugins/tools`)

Portable, zero-dependency Python 3 CLI for transferring a locally reviewed Patina Sports plugin package (`manifest.json` + `Plugin.js`) to the Android TV debug harness `com.hantekllc.iptvrs.slotlab`.

## Safety Properties
- **Dry-run by default** (`--apply` required to run `adb`).
- **Explicit trusted digest**: `--sha256` must match both `manifest.json` and `Plugin.js` bytes before any `adb` call.
- **Locked target & geometry**: `com.hantekllc.iptvrs.slotlab` only; `cards` or `list` geometry only; explicit `--serial` required.
- **App-private staged transfer**: uses `adb -s <serial> shell "run-as com.hantekllc.iptvrs.slotlab sh -c <shlex-quoted>"` into `files/plugins/.stage/`, stops the process first (`am force-stop`), backs up active files to `files/plugins/.prev/`, verifies on-device `sha256sum` + `geometry.txt`, and switches. Zero shared storage.

## Usage
```sh
# Dry-run (default, zero adb calls)
python3 tv_transfer.py --serial <adb-serial> --package-dir <dir> --sha256 <64-hex>

# Apply staged transfer
python3 tv_transfer.py --serial <adb-serial> --package-dir <dir> --sha256 <64-hex> --apply

# Rollback to files/plugins/.prev
python3 tv_transfer.py --serial <adb-serial> --rollback --apply
```
