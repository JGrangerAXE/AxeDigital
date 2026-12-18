# Website photo updates

This folder contains the website's optimized photographs. The `hero` folder holds the three homepage background slides. The `site` folders hold the fixed photo slots used by the rest of the website. Logos and certification marks are separate in `public/logos/` and are not part of this photo tool.

## Replace a website photo

1. Use an approved photograph that is cleared for public website use.
2. In Windows Explorer, open the matching photo folder under `public/media/site/` and drop the JPG, JPEG, PNG, or WebP file there. Keep its original filename.
3. Open PowerShell and run:

   ```powershell
   Set-Location 'C:\Dev\Axe Digital'
   .\scripts\Update-WebsitePhotos.ps1
   ```

4. The script finds incoming photographs in the approved folders. It processes them one at a time and only offers existing slots in the folder where each incoming photo was placed. Choose a slot, review the pages that use it, and confirm. Enter `S` to skip a photo or `Q` to stop; skipped and remaining source files stay where they are.
5. The converter applies orientation, preserves proportions, avoids enlarging small images, creates WebP, and removes image metadata. It validates the temporary file before replacing the active photo. The previous photo and successfully processed original are saved outside `public/` in the ignored `.site-photo-staging/` folder.
6. Preview the result locally:

   ```powershell
   .\start-dev.ps1
   ```

   Open <http://localhost:3000> and review every affected page, including the crop on mobile and desktop.

## Folder and slot guide

| Folder | Fixed photo slots | Current pages using the slots |
|---|---|---|
| `site/home/` | `life-01.webp`, `life-02.webp`, `life-04.webp`, `life-05.webp` | Home |
| `site/about/` | `crew.webp`, `fabrication-shop.webp` | About and Careers; About and What We Do, respectively |
| `site/what-we-do/` | `construction-site.webp`, `structural-beam.webp` | What We Do; What We Do and Careers, respectively |
| `site/careers/` | `page-hero.webp`, `machine-operation.webp`, `hiring-process.webp` | Careers |
| `site/shared/` | `telehandler-detail.webp` | Home and Careers |

The missing `life-03.webp` is intentional: the third homepage gallery image uses the shared `site/shared/telehandler-detail.webp` slot. Replacing a shared slot updates every existing use shown above. The slot catalog used by the scripts is `scripts/photo-slots.json`; routine replacements do not require editing it or website source code.

## Publish approved photo changes

After previewing and approving the local appearance, run:

```powershell
Set-Location 'C:\Dev\Axe Digital'
.\scripts\Publish-WebsitePhotos.ps1
```

The publisher verifies the repository, `main` branch, existing remote, remote branch, active WebP files, and working tree. It lists the exact changed active photo files and asks before committing and pushing. It does not stage source originals, incoming files, README files, code, or unrelated files. A successful GitHub push should start the existing Vercel deployment; check the deployed website after it completes.

The hero workflow remains available with its existing commands:

```powershell
.\scripts\Update-HeroPhotos.ps1
.\scripts\Publish-HeroPhotos.ps1
```

The hero commands retain their three-slot selection and use the shared photo slot catalog and publishing safeguards. The first deployment of the site-wide photo tools and the new page paths is a separate implementation change; photo-only publishing is for routine replacements after that change is deployed.

## Troubleshooting and important rules

- **No incoming photos found:** Confirm the photo is in an approved `site` folder and has a `.jpg`, `.jpeg`, `.png`, or `.webp` extension. Active slot filenames are reserved.
- **Unsupported or corrupt image:** Use an image that opens correctly and is one of the supported formats. Failed conversion leaves the source and active photo unchanged.
- **Low resolution warning:** Choose a higher-resolution original when available. The tool never enlarges a photo to meet the recommendation.
- **Wrong slot or shared-photo warning:** Answer `N` at confirmation or enter `S` to skip. Review the affected-page list before confirming.
- **Converter missing:** Install the project dependencies from the project folder with `npm install`, then retry.
- **Git says branch, remote, or working tree is unsafe:** Stop and ask the site administrator to review the repository. Do not change branches or remotes to bypass the check.
- **Push fails:** Read Git's message, check network access and normal Git sign-in, then ask the site administrator. The script does not retry or rewrite history.
- **Browser shows an old photo:** After deployment finishes, hard-refresh with `Ctrl+F5` or check in a private window.
- Do not put confidential or unapproved photographs in `public/media/`. Incoming photos are temporarily web-accessible until successfully processed.
- Do not rename incoming photos to active slot names, delete active WebP files, or place project/customer names in public filenames or page content.
- Keep original photography archived in Axe Media Drop. Local processing backups in `.site-photo-staging/` are ignored and are not published.
- Do not move or replace the brand assets in `public/logos/` with these photo tools.
