# Reading shelf

A free website where anyone can search and read your PDFs. You add PDFs to the `pdfs` folder; the site rebuilds itself.

## Put it online (about 15 minutes, works from a phone browser)

### 1. Create a GitHub repository
1. Make a free account at github.com and tap **New repository**. Name it `pdf-shelf`.
2. Choose **Add file > Upload files** and upload everything from this project (the folders `public`, `pdfs` and the files `build.mjs`, `package.json`, `.gitignore`, `README.md`). Tap **Commit changes**.

### 2. Publish it with Cloudflare Pages (free)
1. Make a free account at dash.cloudflare.com, then open **Workers & Pages > Create > Pages > Connect to Git**.
2. Pick your `pdf-shelf` repository.
3. Use these settings:
   - Build command: `npm install && npm run build`
   - Build output directory: `public`
4. Tap **Save and Deploy**. You get an address like `pdf-shelf.pages.dev` that anyone can open.

(Netlify works the same way: build command `npm install && npm run build`, publish directory `public`.)

### 3. Use your own domain name
1. Buy a name at Cloudflare Registrar or Namecheap (about $10 to $12 a year).
2. In your Cloudflare Pages project, open **Custom domains > Set up a domain** and follow the steps. If the domain is bought at Cloudflare, it connects automatically.

## Adding or removing PDFs later
1. Open your repository on GitHub and go into the `pdfs` folder.
2. **Add file > Upload files** to add PDFs, or open a PDF and use the trash icon to remove it.
3. Tap **Commit changes**. Cloudflare rebuilds the site in about a minute and the new PDFs are searchable.

## Notes
- Each PDF must be under 25 MB (Cloudflare Pages limit per file).
- Scanned PDFs with no real text can be found by title only.
- The file name becomes the title: `Annual_Report_2026.pdf` shows as "Annual Report 2026".
- Everything in `pdfs` is public to anyone with the website address.

## Run it on a computer (optional)
```
npm install
npm run build
npx serve public
```
