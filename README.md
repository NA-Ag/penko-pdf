# Penko PDF

A PDF reader and editor that works offline in your browser. Penko PDF is a free, open-source alternative to Adobe Acrobat and online PDF tools. Your documents are never uploaded: everything happens on your own computer.

Open it at [pdf.penkosoftware.org](https://pdf.penkosoftware.org/).

## Features

- **Private by design**: no accounts, no tracking and no uploads.
- **Saved as you work**: your document is still there after a refresh, with a list of files and a Trash.
- **Works offline**: after your first visit, the website opens without internet. The whole app is also one HTML file you can keep and open from disk.
- **Read**: scroll through all the pages, search the whole document, select text, zoom, page previews, bookmarks and a focus view.
- **Mark up**: highlight selected text, draw, and add rectangles, text, stamps, pictures and drawn signatures. Drag any mark to move it.
- **Number pages**: page numbers, headers, footers and watermarks on the pages you choose.
- **Organize**: merge PDFs and pictures, then reorder, rotate, duplicate, remove or extract pages.
- **Edit existing text**: replace simple lines written in standard PDF fonts.
- **Forms**: fill in PDF forms, or add text fields and checkboxes to a page.
- **Redact**: black out areas by hand, or find words, email addresses and long numbers to cover.
- **Read scans**: recognize English and Spanish text, and make a scan searchable.
- **Extract tables**: check a table, correct it and download it as CSV.
- **Protect and shrink**: lock a copy with a password (AES-256), or make its pictures smaller.
- **Print** the pages with their marks.
- **Compare**: see two PDFs side by side, with the differences in red.
- **Inspect**: check a file for metadata, attachments, scripts, links and invisible text.
- **Private workspace**: keep your work encrypted with a password.
- **English and Spanish**, with a light and a dark theme.

## How to use it

### Open and combine files

1. Choose **Open PDF**, or drop files onto the page. A PNG, JPEG or WebP picture becomes a page. **Try an example** opens a short sample.
2. Choose **Add PDFs** to join more files to the end.
3. Drag a page in the **Pages** list to move it, or choose **Organize pages** to move, duplicate or remove pages. To keep only some, write them in the order you want, such as `3, 1-2`.

You can open up to 100 files, 1,000 pages and 80 MB at once.

### Mark up a page

Select some text and choose **Highlight** to mark it. You can also pick **Pen**, **Highlight**, **Rectangle** or **Text** above the page and draw where you want. Stamps, pictures and signatures are in **Tools**. The **Marks** panel lists what is on each page, and there you can remove any mark or edit texts, stamps, pictures and signatures.

With **Read** active, click a mark to choose it. Drag it to move it, drag its corner to resize it, or press Delete to remove it. Double-click a text, stamp, picture or signature to edit it.

**Page numbers and headers** and **Watermark**, in **Tools**, add the same text to many pages at once.

A drawn signature is a visible mark, not a digital certificate.

### Save your work

Choose **Export**, pick the pages and choose one of two kinds of PDF:

- **Keep original text and graphics** gives the best quality, and the text can still be searched. Web links, links between the pages and bookmarks are kept. Notes and filled fields become part of the page.
- **Flatten to images** keeps only what you see. Use it for files with layers or protection.

Turn on **Smaller pictures** to make the file lighter, or write a **Password** that people will need to open it. The password cannot be recovered.

**Check size** shows how large the file will be before you download it. An exported PDF is a finished copy, so its marks can no longer be edited one by one. To continue editing later, use the private workspace.

### Saved as you work

Your document is saved in this browser as you edit, and the bar at the bottom shows **Saved in this browser**. It opens again after you refresh or close the page. Dark mode, the language and other display choices are remembered too.

- **My files**, inside **Files**, lists your work. The ✕ button moves a file to **Trash**, where you can restore it or delete it for good.
- If you edit the same file in two tabs, the later edit becomes a separate copy, so neither one is lost.
- **Undo** and **Redo** still work after a refresh. The latest steps are stored with the file and deleted with it.
- PDFs that need a password and private workspaces are not kept this way.
- On a shared computer, move your files to **Trash** and delete them there when you finish.
- Clearing the site's data removes these files, and some browsers do it after a long time without a visit. Download a copy of anything important.

### Redact information

1. Choose **Tools**, then **Redact areas** and drag over what you want to hide. **Find and redact** looks for text for you.
2. Check every page. Scans and pictures are not searched.
3. Choose **Export**. A document with redactions can only be exported as images, with those areas in solid black.

Your original PDF is not changed, so share only the exported copy.

### Fill in a form

Open the form by itself, then choose **Tools** and **Fill form**. Do this before adding any marks. Signed, protected and XFA forms cannot be filled in.

### Read a scan

Choose **Tools**, then **Read a scan**. Pick the language and up to 25 pages. Correct the text if needed, then download it as text or as a searchable PDF.

### Keep a private copy

1. Choose **Library**, then **Private workspace** and **Start private workspace**.
2. Set a password of at least 12 characters. It cannot be recovered if you lose it.
3. While you edit, an encrypted copy is saved in this browser every minute. The screen locks after five minutes without activity.
4. Choose **Encrypted backup** to download a copy. Clearing the site's data removes the ones in the browser.

### Shortcuts

| Keys | Action |
|---|---|
| Ctrl/⌘ + O, Ctrl/⌘ + S | Open, export |
| Ctrl/⌘ + P | Print |
| Ctrl/⌘ + F | Search |
| Ctrl/⌘ + Z, Ctrl/⌘ + Y | Undo, redo |
| Ctrl/⌘ + +, Ctrl/⌘ + − | Zoom in, zoom out. Ctrl and the wheel also work |
| Ctrl/⌘ + 0, 2, 1 | Fit the page, fit the width, actual size |
| ← →, Home, End | Previous or next page, first page, last page |
| Space, Page Down | Move down |
| Delete | Remove the chosen mark |
| F8 | Focus view |
| Esc | Put down the tool, or leave the focus view |
| Ctrl/⌘ + / | This list |

## Files

| File | What it is | Safe to share? |
|---|---|---|
| `.pdf` | An exported copy, without encryption | After checking it. The original-text kind can include hidden text |
| `.png` | One page as a picture | After checking it |
| `.pprivate` | An encrypted backup with the complete original PDFs, even removed pages | No, it is for editing |
| `.csv`, `.txt` | A table or recognized text | After checking it |

## Works with other Penko apps

Choose **Tools**, then **Penko Office**, and open the downloaded file in the other app.

- **Penko Writer** receives the text of the pages.
- **Penko Calc** receives a table as CSV.
- **Penko Show** receives one slide per page.
- **Penko Paint** receives a page, or a part of it, as a picture.
- **Penko Thought** receives a notebook with one note per page.

## Run it on your computer

**You need:** Node.js 22

```bash
npm install
npm run dev        # http://localhost:3111/
```

## Build

```bash
npm run build      # output in dist/
```

`dist/Penko-PDF.html` is the complete app in one file. Open it directly in Firefox or Chromium.

## Tests

```bash
npm run typecheck
npm test
```

## Technology

React 19 and TypeScript, built with Vite. PDFs are read with PDF.js and written with pdf-lib and jsPDF, and scans are read with Tesseract.js. All four are included in `vendor/` with their licences, and the build writes the full notices to `dist/NOTICES.txt`. Encryption uses the browser's own Web Crypto (PBKDF2 and AES-GCM).

## Status

Penko PDF is in beta. Keep a copy of important files.

## Support

Found a bug or have an idea? Please open an issue on GitHub.

## License

Penko PDF is free software under the GNU General Public License v3.0. You can use, study, change and share it, as long as you share your changes under the same license. See [LICENSE.md](LICENSE.md).
