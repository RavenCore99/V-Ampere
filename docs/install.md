# Install V-Ampere on CachyOS

Open a terminal as your regular user on the target PC. Run this line.

```bash
curl -fsSL --proto '=https' --connect-timeout 15 --retry 3 "https://raw.githubusercontent.com/RavenCore99/V-Ampere/V1/install.sh?v=$(date +%s)" | bash
```

Approve missing packages if pacman asks. Only this step uses sudo.

Wait for **100%** and open **V-Ampere** from Applications.

Run the same command to update. The installer resolves the tip of `V1` with Git, downloads that exact archive and prints its commit ID when the update succeeds. It keeps that ID in `~/.local/share/v-ampere/current/../revision`. If the download or build fails, the launcher keeps the previous release.

The command executes the public V1 installer. Use it only if you trust this repository.

It downloads the source, installs locked npm dependencies and Electron, then builds the player.

No GitHub account, checkout or file transfer is required.

The launcher is `~/.local/bin/v-ampere`. Previous builds stay under `~/.local/share/v-ampere/releases`.

The current release changes only after verification. Default file associations stay unchanged.

For plain output set `V_AMPERE_MOTION=0` or `NO_COLOR=1` on the Bash process.

Developers with a prepared checkout can use `bash install.sh --local`.
