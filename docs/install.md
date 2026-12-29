# CachyOS installation

The private V1 branch requires a GitHub account with repository access and Node.js 22.12 or newer.

On a new CachyOS machine, install dependencies and sign in first.

```bash
sudo pacman -S --needed github-cli git nodejs npm gcc pkgconf mpv ffmpeg xdg-user-dirs desktop-file-utils gtk3 nss alsa-lib libxss
gh auth login
```

Run the following line as your regular user. It fetches and executes the installer from V1, so use it only if you trust that branch.

```bash
rev=$(gh api repos/RavenCore99/V-Ampere/commits/V1 --jq .sha) && installer=$(gh api -H 'Accept: application/vnd.github.raw+json' "repos/RavenCore99/V-Ampere/contents/install.sh?ref=$rev") && bash -c "$installer" install.sh --revision "$rev"
```

The command resolves the V1 commit first and checks that the installer and downloaded source match. If V1 changes during installation, repeat the command.

Launch **V-Ampere** from your desktop menu or run `~/.local/bin/v-ampere`. You can pass local media paths as arguments. The installer requires no sudo and does not change default file associations. It downloads Electron and builds the native helper and renderer locally. Rerun the command to update.

Releases live under `~/.local/share/v-ampere/releases`. The `current` symlink changes after a successful build. For rollback, point it to a previous release's `source` directory. Remove obsolete releases when you no longer need them. Each includes its own dependencies.

To uninstall, remove the launcher, `~/.local/share/applications/v-ampere.desktop`, and the V-Ampere release directory. Adjust these paths if you set `XDG_DATA_HOME`, `XDG_BIN_HOME` or `V_AMPERE_DATA_HOME`. Library folder preferences and cached covers remain under the Electron user data directory. Removing a watched folder in the app never deletes the original media.

## Install an existing checkout

With dependencies already installed in the checkout, run `bash install.sh --local`. This builds the working tree and copies the renderer, playback helper, Electron runtime and file watcher into a new user release. The launcher keeps working when the original checkout is unmounted. Run the same command again to install later local changes.

Verify the entry with `desktop-file-validate ~/.local/share/applications/v-ampere.desktop` and launch it with `gtk-launch v-ampere` on a standard XDG desktop.
