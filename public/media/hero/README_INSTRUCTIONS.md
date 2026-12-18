# Homepage hero photo updates

## Purpose

This folder contains the three photographs shown behind the Axe Build homepage headline. They display in this order and change every eight seconds:

1. `hero-01.webp`
2. `hero-02.webp`
3. `hero-03.webp`

The website uses only those three fixed filenames. The update script converts your incoming photo and replaces the slot you choose.

For photographs elsewhere on the website, use the site-wide instructions in `public/media/README_INSTRUCTIONS.md` and run `Update-WebsitePhotos.ps1` / `Publish-WebsitePhotos.ps1`.

Initial image preparation record:

| Slot | Source description | Original size | Optimized WebP size |
|---|---|---:|---:|
| 1 | College construction project | 1024 × 576, 207.6 KB | 1024 × 576, 120.1 KB |
| 2 | Steel building under construction | 1024 × 576, 203.4 KB | 1024 × 576, 116.0 KB |
| 3 | Large commercial construction project | 2048 × 1152, 261.7 KB | 2048 × 1152, 232.3 KB |

## Add a photograph

1. Obtain a photograph approved for public website use.
2. Drag or copy the JPG, JPEG, PNG, or WebP file into `public/media/hero/`.
3. Leave its original filename unchanged. Do not rename it to `hero-01.webp`, `hero-02.webp`, or `hero-03.webp`.
4. Open PowerShell in the Axe Digital project folder.
5. Run:

   ```powershell
   .\scripts\Update-HeroPhotos.ps1
   ```

6. If asked, select the incoming photo. Choose slot 1, 2, or 3, then confirm. The script optimizes the image, checks its output, and moves the incoming original into an ignored local backup folder outside `public/`.

The image tool uses the project's Sharp dependency. If it is missing, open PowerShell in the project folder and run `npm install`.

## Preview locally

Run:

```powershell
.\start-dev.ps1
```

Open <http://localhost:3000>. Review the slideshow and make sure the new photograph crops well on the screen sizes you use. Press **Pause photos** if you need more time to inspect a slide.

## Publish a photo update

After the initial slideshow implementation has been deployed, run:

```powershell
.\scripts\Publish-HeroPhotos.ps1
```

The script checks the repository, branch, remote, working tree, and remote branch before it proceeds. It shows the changed active hero images and asks you to confirm. Only changed `hero-XX.webp` files are committed and pushed to the existing production branch. Vercel should start a deployment after a successful push. Check the website after deployment succeeds.

## Troubleshooting

- **No incoming images found:** Check that the file is in this folder and has a `.jpg`, `.jpeg`, `.png`, or `.webp` extension. The three active `hero-XX.webp` names are reserved.
- **Unsupported format:** Save or export an approved copy as JPG, JPEG, PNG, or WebP, then try again.
- **Converter missing:** From the project folder run `npm install`, then retry.
- **Corrupt image:** Open the photo on your computer. If it will not open, obtain a clean copy and try again. The active slot remains unchanged when conversion fails.
- **Low resolution warning:** A photo under 1600 × 900 may look soft on a large screen. Choose a higher-resolution approved original when available. The script never enlarges it artificially.
- **Wrong photo selected:** Before confirming, answer `N` to cancel. If already replaced, run the update script with the correct photo and slot; the prior slot and processed source are retained under `.hero-photo-staging` outside `public/`.
- **Branch mismatch:** Stop and ask the site administrator to verify the production branch. Do not create or switch branches to bypass the check.
- **Remote branch is ahead:** Stop and ask the site administrator to update/review the local project before retrying.
- **Unrelated staged or working changes:** Stop and ask the site administrator to review them. The publisher will not include unrelated files.
- **Push failed:** Read Git's error, check network access and your normal Git sign-in, and ask the site administrator for help. The script does not retry or rewrite history.
- **Browser shows an old photo:** Hard-refresh with `Ctrl+F5`, or check in a private window after the deployment has completed.

## Important

- Do not rename incoming photos to the fixed slot names or delete the three active WebP files.
- Do not put confidential or unapproved photographs in this public folder.
- Do not add customer or project names to public captions or website source code.
- Keep original photographs archived in Axe Media Drop. Local staging copies are ignored and are not part of the website.
- Replacing a photo does not require editing website source code.
- The first slideshow implementation is deployed separately. The publishing script is for routine photo changes after that deployment.
