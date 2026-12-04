# Spud (short for Spec Buddy)

Spud is a Figma plugin for writing documentation and specs right next to your designs. You mark a frame on the
canvas as a **Doc**. Spud turns it into Markdown and syncs it to a GitHub repository, so developers find the
spec in their repo, and you keep writing in Figma.

> **Test release:** this is an early version (v0.1) for user testing. Expect rough edges.

## Install (for testers)

You need the **Figma desktop app**. Development plugins do not run in the browser.

1. Go to the [Releases page](https://github.com/iZeColdeBlue/Spud/releases) and download `Spud-v0.1.zip`
   from the latest release.
2. Unzip it. You get a `Spud` folder with `manifest.json` and a `dist` folder inside.
3. Open any file in Figma.
4. Click the **Figma logo** (top left) → **Plugins** → **Development** → **Import plugin from manifest…**
5. In the file dialog, open the unzipped `Spud` folder and select **`manifest.json`**.
6. Run it: Figma logo → **Plugins** → **Development** → **Spud**. From now on Spud is listed with your
   plugins.

Keep the `Spud` folder where it is. Figma loads the plugin from there, so moving or deleting it breaks the
plugin.

## For developers

The plugin source lives in [`spud/`](spud/README.md). The release zip contains the built files; if you
clone the code instead, build it first:

```bash
cd spud
npm install
npm run build      # writes dist/code.js and dist/ui.html
npm run check      # typecheck + tests
```

Then import `spud/manifest.json` as in step 4 above.

Design material (mockups, handovers, design decisions) lives in [`design/`](design/). It is not part of the plugin and is left out of ZIP downloads.
